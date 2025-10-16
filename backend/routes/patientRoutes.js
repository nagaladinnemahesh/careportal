const express = require('express');
const router = express.Router();
const Patient = require('../models/Patient');
const { auth, authorize } = require('../middleware/auth');

// @route   GET /api/patients
// @desc    Get all patients
// @access  Private (Admin/Doctor)
router.get('/', auth, authorize('admin', 'doctor'), async (req, res) => {
  try {
    const { search, page = 1, limit = 10 } = req.query;
    
    let query = { isActive: true };
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const patients = await Patient.find(query)
      .populate('assignedDoctor', 'name email')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const count = await Patient.countDocuments(query);

    res.json({
      patients,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      total: count,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching patients', error: error.message });
  }
});

// @route   GET /api/patients/:id
// @desc    Get patient by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const patient = await Patient.findById(req.params.id)
      .populate('assignedDoctor', 'name email specialization');

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    res.json(patient);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching patient', error: error.message });
  }
});

// @route   POST /api/patients
// @desc    Create new patient
// @access  Private (Admin/Doctor)
router.post('/', auth, authorize('admin', 'doctor'), async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      dateOfBirth,
      gender,
      address,
      bloodGroup,
      medicalHistory,
      allergies,
      emergencyContact,
    } = req.body;

    // Validation
    if (!name || !email || !phone || !dateOfBirth) {
      return res.status(400).json({ message: 'Please provide all required fields' });
    }

    // Check for duplicate email or phone
    const existingPatient = await Patient.findOne({ 
      $or: [{ email }, { phone }] 
    });

    if (existingPatient) {
      return res.status(400).json({ message: 'Patient with this email or phone already exists' });
    }

    const patient = new Patient({
      name,
      email,
      phone,
      dateOfBirth,
      gender,
      address,
      bloodGroup,
      medicalHistory,
      allergies,
      emergencyContact,
      assignedDoctor: req.user.role === 'doctor' ? req.userId : undefined,
    });

    await patient.save();

    res.status(201).json({
      message: 'Patient created successfully',
      patient,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error creating patient', error: error.message });
  }
});

// @route   PUT /api/patients/:id
// @desc    Update patient
// @access  Private (Admin/Doctor)
router.put('/:id', auth, authorize('admin', 'doctor'), async (req, res) => {
  try {
    const patient = await Patient.findById(req.params.id);

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    const allowedUpdates = [
      'name', 'email', 'phone', 'dateOfBirth', 'gender', 'address',
      'bloodGroup', 'medicalHistory', 'allergies', 'emergencyContact'
    ];

    allowedUpdates.forEach(field => {
      if (req.body[field] !== undefined) {
        patient[field] = req.body[field];
      }
    });

    await patient.save();

    res.json({
      message: 'Patient updated successfully',
      patient,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error updating patient', error: error.message });
  }
});

// @route   DELETE /api/patients/:id
// @desc    Delete (soft delete) patient
// @access  Private (Admin)
router.delete('/:id', auth, authorize('admin'), async (req, res) => {
  try {
    const patient = await Patient.findById(req.params.id);

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    patient.isActive = false;
    await patient.save();

    res.json({ message: 'Patient deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting patient', error: error.message });
  }
});

module.exports = router;
