// backend/middleware/authUser.js
import jwt from 'jsonwebtoken';

const authUser = async (req, res, next) => {
  // support token sent either as `token` header or `Authorization: Bearer <token>`
  const token =
    req.headers.token ||
    (req.headers.authorization && req.headers.authorization.split(' ')[1]);

  if (!token) {
    return res.json({ success: false, message: 'Not Authorized Login Again' });
  }

  try {
    const token_decode = jwt.verify(token, process.env.JWT_SECRET);

    // keep original behavior: set req.body.userId for existing controllers
    req.body.userId = token_decode.id;

    // also set req.user so controllers that expect req.user._id won't crash
    // keep minimal info to avoid changing other code:
    req.user = {
      _id: token_decode.id,
      // include name/email if present in token (optional)
      ...(token_decode.name ? { name: token_decode.name } : {}),
      ...(token_decode.email ? { email: token_decode.email } : {})
    };

    next();
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

export default authUser;
