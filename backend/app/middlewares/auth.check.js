const jwt = require('jsonwebtoken');
const rolesConfig = require('../../app/utils/roles.json');


function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // 'Bearer TOKEN_STRING' se token nikalne ke liye

  if (!token) return res.status(401).json({ message: "No token, authorization denied" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; 
    next();
  } catch (err) {
    res.status(401).json({ message: "Invalid token" });
  }
}

function authorizePermission(requiredPermission) {
  return (req, res, next) => {
    const userRole = req.user.role; 
    const permissions = rolesConfig[userRole] || []; 

    if (!permissions.includes(requiredPermission)) {
      return res.status(403).json({ message: "Access denied" });
    }
    
    next(); 
  };
}



function verifyApiSecretKey(req, res, next) {
  const apiKey = req.headers['x-api-key'] || req.headers['apikey'] || req.query.api_key;

  if (!apiKey || apiKey !== process.env.X_SECRET_API_KEY) {
    return res.status(401).json({ message: "Invalid API key" });
  }

  next();
}

module.exports = { authenticateToken, authorizePermission, verifyApiSecretKey };