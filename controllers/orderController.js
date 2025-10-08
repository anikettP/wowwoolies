import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import Stripe from 'stripe'
import razorpay from 'razorpay'

// global variables
const currency = 'inr'
const deliveryCharge = 10

// gateway initialize
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)

const razorpayInstance = new razorpay({
    key_id : process.env.RAZORPAY_KEY_ID,
    key_secret : process.env.RAZORPAY_KEY_SECRET,
})

// ---------------------- placeOrder (COD / generic / UPI pre-create) ----------------------
const placeOrder = async (req, res) => {
  try {
    const userId = req.body.userId
    const { address, items, amount, paymentMethod } = req.body

    if (!items || items.length === 0) {
      return res.json({ success: false, message: 'Cart is empty' })
    }

    // create a merchant-local reference (useful for UPI txn tracking)
    const localRef = 'ORDER' + Date.now()

    const orderData = {
      userId,
      items,
      amount: Number(amount),
      address,
      paymentMethod: paymentMethod || 'cod',
      payment: false,            // not paid yet (UPI & COD start as false)
      status: 'Order Placed',
      date: Date.now(),
      localRef
    }

    const order = new orderModel(orderData)
    await order.save()

    // return created order to frontend (PlaceOrder.jsx expects responseUpi.data.order)
    return res.json({ success: true, message: 'Order created', order })

  } catch (error) {
    console.log(error)
    return res.json({ success: false, message: error.message })
  }
}

// ---------------------- placeOrderStripe ----------------------
const placeOrderStripe = async (req,res) => {
    try {
        
        const { userId, items, amount, address} = req.body
        const { origin } = req.headers;

        const orderData = {
            userId,
            items,
            address,
            amount,
            paymentMethod:"Stripe",
            payment:false,
            date: Date.now()
        }

        const newOrder = new orderModel(orderData)
        await newOrder.save()

        const line_items = items.map((item) => ({
            price_data: {
                currency:currency,
                product_data: {
                    name:item.name
                },
                unit_amount: item.price * 100
            },
            quantity: item.quantity
        }))

        line_items.push({
            price_data: {
                currency:currency,
                product_data: {
                    name:'Delivery Charges'
                },
                unit_amount: deliveryCharge * 100
            },
            quantity: 1
        })

        const session = await stripe.checkout.sessions.create({
            success_url: `${origin}/verify?success=true&orderId=${newOrder._id}`,
            cancel_url:  `${origin}/verify?success=false&orderId=${newOrder._id}`,
            line_items,
            mode: 'payment',
        })

        res.json({success:true,session_url:session.url});

    } catch (error) {
        console.log(error)
        res.json({success:false,message:error.message})
    }
}

// ---------------------- verifyUpi (improved) ----------------------
const verifyUpi = async (req, res) => {
  try {
    // expected in body: { orderId, txnId, userId } 
    // note: authUser middleware already attaches userId to req.body in your setup
    const { orderId, txnId, userId: requesterUserId } = req.body;

    if (!orderId) {
      return res.json({ success: false, message: 'orderId is required' });
    }

    // try find by _id first, then by localRef
    let order = null;
    try {
      order = await orderModel.findById(orderId);
    } catch (e) {
      order = null;
    }
    if (!order) {
      order = await orderModel.findOne({ localRef: orderId });
    }

    if (!order) {
      return res.json({ success: false, message: 'Order not found' });
    }

    // If userId provided in request ensure the caller owns the order
    if (requesterUserId && order.userId && order.userId.toString() !== requesterUserId.toString()) {
      return res.json({ success: false, message: 'Not authorized to verify this order' });
    }

    if (order.payment) {
      // already paid
      return res.json({ success: true, message: 'Order already paid', order });
    }

    // mark paid
    order.payment = true;
    order.paymentMethod = 'upi';
    order.paymentDetails = {
      txnId: txnId || null,
      verifiedAt: Date.now()
    };
    order.status = 'Payment Received';

    await order.save();

    // clear user's cart (best-effort)
    try {
      if (order.userId) {
        await userModel.findByIdAndUpdate(order.userId, { cartData: {} });
      }
    } catch (e) {
      console.log('Failed to clear user cart after UPI verify:', e.message);
    }

    return res.json({ success: true, message: 'Payment verified and order placed', order });
  } catch (error) {
    console.log('verifyUpi error:', error);
    return res.json({ success: false, message: error.message || 'Server error' });
  }
};


// ---------------------- placeOrderRazorpay ----------------------
const placeOrderRazorpay = async (req,res) => {
    try {
        
        const { userId, items, amount, address} = req.body

        const orderData = {
            userId,
            items,
            address,
            amount,
            paymentMethod:"Razorpay",
            payment:false,
            date: Date.now()
        }

        const newOrder = new orderModel(orderData)
        await newOrder.save()

        const options = {
            amount: amount * 100,
            currency: currency.toUpperCase(),
            receipt : newOrder._id.toString()
        }

        await razorpayInstance.orders.create(options, (error,order)=>{
            if (error) {
                console.log(error)
                return res.json({success:false, message: error})
            }
            res.json({success:true,order})
        })

    } catch (error) {
        console.log(error)
        res.json({success:false,message:error.message})
    }
}

// ---------------------- verifyRazorpay ----------------------
const verifyRazorpay = async (req,res) => {
    try {
        
        const { userId, razorpay_order_id  } = req.body

        const orderInfo = await razorpayInstance.orders.fetch(razorpay_order_id)
        if (orderInfo.status === 'paid') {
            await orderModel.findByIdAndUpdate(orderInfo.receipt,{payment:true});
            await userModel.findByIdAndUpdate(userId,{cartData:{}})
            res.json({ success: true, message: "Payment Successful" })
        } else {
             res.json({ success: false, message: 'Payment Failed' });
        }

    } catch (error) {
        console.log(error)
        res.json({success:false,message:error.message})
    }
}

// ---------------------- verifyStripe ----------------------
const verifyStripe = async (req, res) => {
  try {
    const { orderId, paymentIntentId, userId } = req.body

    let order = null
    try {
      order = await orderModel.findById(orderId)
    } catch (e) {
      order = null
    }

    if (!order) {
      return res.json({ success: false, message: 'Order not found' })
    }

    if (userId && order.userId && order.userId.toString() !== userId.toString()) {
      return res.json({ success: false, message: 'Not authorized to verify this order' })
    }

    if (order.payment) {
      return res.json({ success: false, message: 'Order already paid' })
    }

    order.payment = true
    order.paymentMethod = 'stripe'
    order.paymentDetails = {
      paymentIntentId: paymentIntentId || null,
      verifiedAt: Date.now()
    }
    order.status = 'Payment Received'

    await order.save()

    try {
      if (order.userId) {
        await userModel.findByIdAndUpdate(order.userId, { cartData: {} })
      }
    } catch (e) {
      console.log('Failed to clear user cart after Stripe verify:', e.message)
    }

    return res.json({ success: true, message: 'Stripe payment verified', order })
  } catch (error) {
    console.log(error)
    return res.json({ success: false, message: error.message })
  }
}

// ---------------------- allOrders / userOrders / updateStatus ----------------------
const allOrders = async (req,res) => {
    try {
        const orders = await orderModel.find({})
        res.json({success:true,orders})
    } catch (error) {
        console.log(error)
        res.json({success:false,message:error.message})
    }
}

const userOrders = async (req,res) => {
    try {
        const { userId } = req.body
        const orders = await orderModel.find({ userId })
        res.json({success:true,orders})
    } catch (error) {
        console.log(error)
        res.json({success:false,message:error.message})
    }
}

const updateStatus = async (req,res) => {
    try {
        const { orderId, status } = req.body
        await orderModel.findByIdAndUpdate(orderId, { status })
        res.json({success:true,message:'Status Updated'})
    } catch (error) {
        console.log(error)
        res.json({success:false,message:error.message})
    }
}

// ---------------------- checkOrderStatus (NEW) ----------------------
const checkOrderStatus = async (req, res) => {
  try {
    const { orderId } = req.body;
    if (!orderId) return res.json({ success: false, message: 'orderId required' });

    let order = null;
    try {
      order = await orderModel.findById(orderId);
    } catch (e) {
      order = null;
    }

    if (!order) {
      order = await orderModel.findOne({ localRef: orderId });
    }

    if (!order) {
      return res.json({ success: false, message: 'Order not found' });
    }

    return res.json({ success: true, payment: !!order.payment, order });
  } catch (error) {
    console.log('checkOrderStatus error:', error.message);
    return res.json({ success: false, message: error.message });
  }
}

// ---------------------- exports ----------------------
export {
  verifyRazorpay,
  verifyStripe,
  placeOrder,
  placeOrderStripe,
  placeOrderRazorpay,
  allOrders,
  userOrders,
  updateStatus,
  verifyUpi,
  checkOrderStatus    // <-- newly added
}
