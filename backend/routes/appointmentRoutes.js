const express = require('express');
const router = express.Router();
const Appointment = require('../models/Appointment');
const Patient = require('../models/Patient');
const User = require('../models/User');
const { auth, authorize } = require('../middleware/auth');

// @route   GET /api/appointments
// @desc    Get all appointments
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { status, date, doctorId, patientId } = req.query;
    
    let query = {};

    // Role-based filtering
    if (req.user.role === 'doctor') {
      query.doctorId = req.userId;
    } else if (req.user.role === 'patient') {
      const patient = await Patient.findOne({ email: req.user.email });
      if (patient) {
        query.patientId = patient._id;
      }
    }

    // Additional filters
    if (status) query.status = status;
    if (doctorId) query.doctorId = doctorId;
    if (patientId) query.patientId = patientId;
    if (date) {
      const startDate = new Date(date);
      const endDate = new Date(date);
      endDate.setDate(endDate.getDate() + 1);
      query.date = { $gte: startDate, $lt: endDate };
    }

    const appointments = await Appointment.find(query)
      .populate('patientId', 'name email phone')
      .populate('doctorId', 'name email specialization')
      .sort({ date: 1, time: 1 });

    // Transform appointments to include names
    const transformedAppointments = appointments.map(apt => ({
      _id: apt._id,
      patientId: apt.patientId._id,
      patientName: apt.patientId.name,
      doctorId: apt.doctorId._id,
      doctorName: apt.doctorId.name,
      date: apt.date,
      time: apt.time,
      reason: apt.reason,
      status: apt.status,
      diagnosis: apt.diagnosis,
      prescription: apt.prescription,
      notes: apt.notes,
      createdAt: apt.createdAt,
      updatedAt: apt.updatedAt,
    }));

    res.json(transformedAppointments);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching appointments', error: error.message });
  }
});

// @route   GET /api/appointments/:id
// @desc    Get appointment by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.id)
      .populate('patientId', 'name email phone dateOfBirth medicalHistory')
      .populate('doctorId', 'name email specialization');

    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    // Authorization check
    if (
      req.user.role === 'doctor' && 
      appointment.doctorId._id.toString() !== req.userId.toString()
    ) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json(appointment);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching appointment', error: error.message });
  }
});

// @route   POST /api/appointments
// @desc    Create new appointment
// @access  Private
router.post('/', auth, async (req, res) => {
  try {
    const { patientId, doctorId, date, time, reason } = req.body;

    // Validation
    if (!patientId || !doctorId || !date || !time || !reason) {
      return res.status(400).json({ message: 'Please provide all required fields' });
    }

    // Verify patient exists
    const patient = await Patient.findById(patientId);
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    // Verify doctor exists
    const doctor = await User.findById(doctorId);
    if (!doctor || doctor.role !== 'doctor') {
      return res.status(404).json({ message: 'Doctor not found' });
    }

    // Check for conflicting appointments
    const appointmentDate = new Date(date);
    const conflictingAppointment = await Appointment.findOne({
      doctorId,
      date: appointmentDate,
      time,
      status: { $ne: 'cancelled' },
    });

    if (conflictingAppointment) {
      return res.status(400).json({ 
        message: 'This time slot is already booked for this doctor' 
      });
    }

    const appointment = new Appointment({
      patientId,
      doctorId,
      date: appointmentDate,
      time,
      reason,
      status: 'scheduled',
    });

    await appointment.save();

    const populatedAppointment = await Appointment.findById(appointment._id)
      .populate('patientId', 'name email phone')
      .populate('doctorId', 'name email specialization');

    res.status(201).json({
      message: 'Appointment created successfully',
      appointment: populatedAppointment,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error creating appointment', error: error.message });
  }
});

// @route   PUT /api/appointments/:id
// @desc    Update appointment
// @access  Private
router.put('/:id', auth, async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    // Authorization check
    if (
      req.user.role === 'doctor' && 
      appointment.doctorId.toString() !== req.userId.toString()
    ) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const allowedUpdates = ['date', 'time', 'reason', 'status', 'diagnosis', 'prescription', 'notes'];

    allowedUpdates.forEach(field => {
      if (req.body[field] !== undefined) {
        appointment[field] = req.body[field];
      }
    });

    await appointment.save();

    const populatedAppointment = await Appointment.findById(appointment._id)
      .populate('patientId', 'name email phone')
      .populate('doctorId', 'name email specialization');

    res.json({
      message: 'Appointment updated successfully',
      appointment: populatedAppointment,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error updating appointment', error: error.message });
  }
});

// @route   DELETE /api/appointments/:id
// @desc    Delete appointment
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    // Authorization check
    if (
      req.user.role !== 'admin' &&
      appointment.doctorId.toString() !== req.userId.toString()
    ) {
      return res.status(403).json({ message: 'Access denied' });
    }

    await Appointment.findByIdAndDelete(req.params.id);

    res.json({ message: 'Appointment deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting appointment', error: error.message });
  }
});

module.exports = router;