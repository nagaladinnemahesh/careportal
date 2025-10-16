const express = require("express");
const router = express.Router()
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const {auth, authorize} = require('../middleware/auth')

// generating jwt token

const generateToken = (userId) => {
    return jwt.sign(
        {userId},
        process.env.JWT_SECRET || 'Mahesh0404',
        {expiresIn: '7d'}
    )
}

// registering a new user

router.post('/signup', async (req, res) => {
    try {
        const {name, email, password, role, phone, specialization} = req.body

        // validation
        if (!name || !email || !password){
            return res.status(400).json({
                message: 'Please provide all required fileds'
            })
        }

        // creating a new user

        const user = new User({
            name,
            email,
            password,
            role: role || 'patient',
            phone,
            specialization
        });

        await user.save();

        // token generation

        const token = generateToken(user._id)
        res.status(201).json({
            message: 'User registered successfully',
            token,
            user: user.toJSON()
        })
    } catch(error){
        console.error('Signup error:', error);
        res.status(500).json({
            message: 'Error creating user', error: error.message
        })
    }
})

// user login 

router.post('/login', async (req,res) => {
    try{
        const {email, password} = req.body;

        // validation
        if (!email || !password){
            return res.status(400).json({
                message: 'Please provide email and password'
            })
        }

        // finding user

        const user = await User.findOne({email});
        if (!user) {
            return res.status(401).json({
                message: 'Invalid credentials'
            })
        }

        // checking password 

        const isPasswordValid = await user.comparePassword(password);
        if (!isPasswordValid){
            return res.status(401).json({
                message: "Invalid credentials"
            })
        }

        // generating token

        const token = generateToken(user._id);
        res.json({
            message: 'Login Successfull',
            token,
            user: user.toJSON(),
        })
    } catch(error){
        console.error('Login error:', error);
        res.status(500).json({
            message: 'Error logging in', error: error.message
        })
    }
})

router.get('/profile', auth, async (req, res) => {
  try {
    res.json({ user: req.user.toJSON() });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching profile', error: error.message });
  }
});

// @route   PUT /api/users/profile
// @desc    Update user profile
// @access  Private
router.put('/profile', auth, async (req, res) => {
  try {
    const { name, phone, specialization } = req.body;

    const user = await User.findById(req.userId);
    
    if (name) user.name = name;
    if (phone) user.phone = phone;
    if (specialization && user.role === 'doctor') user.specialization = specialization;

    await user.save();

    res.json({
      message: 'Profile updated successfully',
      user: user.toJSON(),
    });
  } catch (error) {
    res.status(500).json({ message: 'Error updating profile', error: error.message });
  }
});

// @route   GET /api/users/doctors
// @desc    Get all doctors
// @access  Private
router.get('/doctors', auth, async (req, res) => {
  try {
    const doctors = await User.find({ role: 'doctor' }).select('-password');
    res.json(doctors);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching doctors', error: error.message });
  }
});

// @route   GET /api/users/doctors/stats
// @desc    Get doctor statistics
// @access  Private (Admin/Doctor)
router.get('/doctors/stats', auth, authorize('admin', 'doctor'), async (req, res) => {
  try {
    const Appointment = require('../models/Appointment');
    const stats = await Appointment.aggregate([
      {
        $group: {
          _id: '$doctorId',
          totalAppointments: { $sum: 1 },
          completedAppointments: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
          },
        },
      },
    ]);

    res.json(stats);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching statistics', error: error.message });
  }
});

module.exports = router