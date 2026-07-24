const User = require('../models/user.model');
const AuthCheck = require('../middlewares/auth.check');
const bcryptjs = require('bcryptjs');
const jwt = require('jsonwebtoken');
const {uploadFileOnCloudinary} =require('../utils/file.upload.on.cloudinary');
const sendEmail = require('../utils/send.email');
const OtpModel = require("../models/otp.model")

class UserController {
    // Create a new user
    async createUser(req, res) {
        try {
            const { name, email, password } = req.body;
            if (!name || !email || !password) {
                return res.status(400).json({
                    status: false,
                    message: "All fields are required",
                });
            }
            
            
            // check if the user already exists
            const existingUser = await User.findOne({ email });
            if (existingUser) {
                return res.status(400).json({ message: 'User already exists' });
            }

            const salt = await bcryptjs.genSalt(10);
            const hashPassword = await bcryptjs.hash(password, salt);


            // Create a new user
            const user = new User({
                name,
                email,
                password: hashPassword,
            });

            // upload profile image if provided
            if (req.file) {
                const profileImagePath = req.file.path;
                const cloudinaryResponse = await uploadFileOnCloudinary(profileImagePath);
                user.profilePicture = cloudinaryResponse.url;
            }
            // send otp on email for verification
            await sendEmail(req,user);
            // Save the user to the database
            await user.save();

            res.status(201).json({ message: 'User created successfully', user });
        } catch (error) {
            console.log("Error :",error.message)
            res.status(400).json({ message: error.message });
        }
    }
    async verifyOtp(req,res){
         try {
            const { email, otp } = req.body;
        
            if (!email || !otp) {
                return res.status(400).json({ status: false, message: "All fields are required" });
            }
            const existingUser = await User.findOne({ email });

            // Check if email doesn't exists
            if (!existingUser) {
                return res.status(404).json({ status: "failed", message: "Email doesn't exists" });
            }

            // Check if email is already verified
            if (existingUser.isVerified) {
                return res.status(400).json({ status: false, message: "Email is already verified" });
            }
            // Check if there is a matching email verification OTP
            const emailVerification = await OtpModel.findOne({ userId: existingUser._id, otp });
            if (!emailVerification) {
                if (!existingUser.isVerified) {
                    // console.log(existingUser);
                    await sendEmail(req, existingUser);
                    return res.status(400).json({ status: false, message: "Invalid OTP, new OTP sent to your email" });
                }
                return res.status(400).json({ status: false, message: "Invalid OTP" });
            }
            // Check if OTP is expired
            const currentTime = new Date();
            // 15 * 60 * 1000 calculates the expiration period in milliseconds(15 minutes).
            const expirationTime = new Date(emailVerification.createdAt.getTime() + 15 * 60 * 1000);
            if (currentTime > expirationTime) {
                // OTP expired, send new OTP
                await sendEmail(req, existingUser);
                return res.status(400).json({ status: "failed", message: "OTP expired, new OTP sent to your email" });
            }
            // OTP is valid and not expired, mark email as verified
            existingUser.isVerified = true;
            await existingUser.save();

            // Delete email verification document
            await OtpModel.deleteMany({ userId: existingUser._id });
            return res.status(200).json({ status: true, message: "Email verified successfully" });


        } catch (error) {
            console.error(error);
            res.status(500).json({ status: false, message: "Unable to verify email, please try again later" });
        }
    }

    async loginUser(req, res) {
        try {
            const { email, password } = req.body;

            // Check if the user exists
            const user = await User.findOne({ email });
            if (!user) {
                return res.status(400).json({
                    status: false,
                    message: 'Invalid email or password'
                });
            }

            // Check if the password is correct
            const isMatch = await bcryptjs.compare(password, user.password);
            if (!isMatch) {
                return res.status(400).json({
                    status: false,
                    message: 'Invalid email or password'
                });
            }
            // Generate access token using JWT
            const accesstoken = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '10m' });
            const refreshtoken = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
            user.refreshToken = refreshtoken;
            
            await user.save();
            res.cookie("cookie", refreshtoken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'Strict',
                maxAge: 7 * 24 * 60 * 60 * 1000
            });

            return res.status(200).json({
                status: true,
                message: 'Login successful',
                data: user,
                token: {
                    accessToken: accesstoken,
                    refreshToken: refreshtoken
                }
            });
        } catch (error) {
            console.error('Error logging in user:', error);
            return res.status(500).json({
                status: false,
                message: 'Internal server error in login user'
            });
        }
    }

    async logoutUser(req, res) {
        try {
            const userId = req.user.id;
            const user = await User.findById(userId);
            if (!user) {
                return res.status(404).json({
                    status: false,
                    message: 'User not found'
                });
            }

            // Clear the refresh token from the user document
            user.refreshToken = null;
            await user.save();

            // Clear the cookie
            res.clearCookie("cookie", {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'Strict'
            });

            return res.status(200).json({
                status: true,
                message: 'Logout successful'
            });
        } catch (error) {
            console.error('Error logging out user:', error);
            return res.status(500).json({
                status: false,
                message: 'Internal server error in logout user'
            });
        }
    }

    async resetPasswordLink(req, res) {
        try {
            const { email } = req.body;

            // Check if the user exists
            const user = await User.findOne({ email });
            if (!user) {
                return res.status(404).json({
                    status: false,
                    message: 'User not found'
                });
            }

            // Generate token for password reset
            const secret = user._id + process.env.JWT_SECRET;
            const tokenLink = jwt.sign({ userID: user._id }, secret, { expiresIn: '20m' });
            // Reset Link and this link generate by frontend developer
            const resetLink = `${process.env.FRONTEND_HOST}/account/reset-password-confirm/${user._id}/${tokenLink}`;
            //console.log(resetLink);
            // Send password reset email  
            await transporter.sendMail({
                from: process.env.EMAIL_FROM,
                to: user.email,
                subject: "Password Reset Link",
                html: `<p>Hello ${user.name},</p><p>Please <a href="${resetLink}">Click here</a> to reset your password.</p>`
            });
            // Send success response
            res.status(200).json({ status: true, message: "Password reset link sent to your email. Please check your email." });
        } catch (error) {
            console.error('Error sending password reset link:', error);
            return res.status(500).json({
                status: false,
                message: 'Internal server error in sending password reset link'
            });
        }
    }

    async resetPassword(req, res) {
        try {
            const { old_password, new_password, confirm_password } = req.body;
            const { id, token } = req.params;
            const user = await User.findById(id);
            if (!user) {
                return res.status(400).json({ status: false, message: "User not found" });
            }

            // Validate token
            const new_secret = user._id + process.env.JWT_SECRET;
            jwt.verify(token, new_secret);

            if (!old_password || !new_password || !confirm_password) {
                return res.status(400).json({ status: false, message: "Old password, new password and confirm password are required" });
            }

            // Check old password correctness
            const isOldPasswordCorrect = await bcrypt.compare(old_password, user.password);
            if (!isOldPasswordCorrect) {
                return res.status(400).json({ status: false, message: "Old password is incorrect" });
            }

            if (new_password !== confirm_password) {
                return res.status(400).json({ status: false, message: "New password and confirm password do not match" });
            }

            const salt = await bcrypt.genSalt(10);
            const newHashPassword = await bcrypt.hash(new_password, salt);

            user.password = newHashPassword;
            await user.save();

            res.status(200).json({ status: true, message: "Password reset successfully" });
        } catch (error) {
            console.error('Error resetting password:', error);
            return res.status(500).json({
                status: false,
                message: 'Internal server error in resetting password'
            });
        }
    }

    async userDashboard(req,res){
        try {
            // Determine user id from authenticated token
            const userId = req.params.id;
            if (!userId) {
                return res.status(400).json({ status: false, message: 'User id is required' });
            }

            const user = await User.findById(userId).select('-password -__v ');
            if (!user) {
                return res.status(404).json({ status: false, message: 'User not found' });
            }
            if(!user.refreshToken){
                return res.status(401).json({status:false,message:"You are logout. First login to fetch dashboard"})
            }
            // Prepare dashboard payload (extend here as needed: stats, recent activity, orders, etc.)
            const dashboard = {
                user,
                message: 'User dashboard fetched successfully'
            };

            return res.status(200).json({ status: true, data: dashboard });
        } catch (error) {
            console.error('Error fetching user dashboard:', error);
            return res.status(500).json({ status: false, message: 'Internal server error in dashboard' });
        }
    }

}

module.exports = new UserController();