const bloodService = require('./blood.service');
const {
  deliverNotificationToUser,
  deliverNotificationToUsers,
  getNearbyBloodAlertUserIds,
} = require('../../services/notification-delivery.service')

/**
 * POST /api/blood/register-donor
 */
const registerDonor = async (req, res) => {
  try {
    const { blood_group, latitude, longitude, address, city, last_donation_date } = req.body;

    if (!blood_group || !latitude || !longitude) {
      return res.status(400).json({
        success: false,
        message: 'Blood group, latitude, and longitude are required',
      });
    }

    const validGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
    if (!validGroups.includes(blood_group)) {
      return res.status(400).json({
        success: false,
        message: `Invalid blood group. Must be one of: ${validGroups.join(', ')}`,
      });
    }

    const donor = await bloodService.registerDonor(req.user.id, {
      blood_group, latitude, longitude, address, city, last_donation_date,
    });

    return res.status(201).json({
      success: true,
      message: 'Registered as blood donor successfully',
      data: { donor },
    });
  } catch (error) {
    console.error('Register donor error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to register as donor',
    });
  }
};

/**
 * POST /api/blood/create-request
 */
const createRequest = async (req, res) => {
  try {
    const {
      patient_name, blood_group, units_needed, urgency,
      hospital_name, hospital_address, latitude, longitude,
      city, contact_number, description,
    } = req.body;

    if (!patient_name || !blood_group || !latitude || !longitude) {
      return res.status(400).json({
        success: false,
        message: 'Patient name, blood group, latitude, and longitude are required',
      });
    }

    const request = await bloodService.createRequest(req.user.id, {
      patient_name, blood_group, units_needed, urgency,
      hospital_name, hospital_address, latitude, longitude,
      city, contact_number, description,
    });

    const donorIds = await getNearbyBloodAlertUserIds({
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      bloodGroup: blood_group,
      excludeUserId: req.user.id,
      radiusKm: 10,
    })

    if (donorIds.length > 0) {
      await deliverNotificationToUsers({
        io: req.app.get('io'),
        userIds: donorIds,
        type: 'blood_request',
        title: 'New blood request nearby',
        message: `${blood_group} blood is needed for ${patient_name} in ${city || 'your area'}`,
        data: {
          request_id: request.id,
          blood_group,
          city,
        },
      })
    }

    // Emit socket event only to nearby matched users for real-time alert
    const io = req.app.get('io');
    if (io) {
      donorIds.forEach((userId) => {
        io.to(`user:${userId}`).emit('blood:new_request', {
          ...request,
          requester_name: req.user.name,
        });
      })
      io.emit('dashboard:refresh');
    }

    return res.status(201).json({
      success: true,
      message: 'Blood request created successfully',
      data: { request },
    });
  } catch (error) {
    console.error('Create blood request error:', error);
    return res.status(error.message.includes('already have') ? 409 : 500).json({
      success: false,
      message: error.message || 'Failed to create blood request',
    });
  }
};

/**
 * GET /api/blood/nearby-donors
 */
const getNearbyDonors = async (req, res) => {
  try {
    const { latitude, longitude, blood_group, radius } = req.query;

    if (!latitude || !longitude || !blood_group) {
      return res.status(400).json({
        success: false,
        message: 'Latitude, longitude, and blood_group are required',
      });
    }

    const donors = await bloodService.findNearbyDonors(
      parseFloat(latitude),
      parseFloat(longitude),
      blood_group,
      parseFloat(radius) || 25
    );

    return res.status(200).json({
      success: true,
      data: {
        donors,
        total: donors.length,
        search_radius_km: parseFloat(radius) || 25,
      },
    });
  } catch (error) {
    console.error('Find nearby donors error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to find nearby donors',
    });
  }
};

/**
 * POST /api/blood/respond
 */
const respond = async (req, res) => {
  try {
    const { request_id, message } = req.body;

    if (!request_id) {
      return res.status(400).json({
        success: false,
        message: 'Request ID is required',
      });
    }

    const result = await bloodService.respondToRequest(req.user.id, request_id, message);

    if (result?.request?.requester_id) {
      await deliverNotificationToUser({
        io: req.app.get('io'),
        userId: result.request.requester_id,
        type: 'blood_response',
        title: 'Someone responded to your blood request',
        message: `${req.user.name} responded for ${result.request.blood_group} blood request`,
        data: {
          request_id,
          donor_id: req.user.id,
          donor_name: req.user.name,
          donor_phone: req.user.phone || null,
          blood_group: result.request.blood_group,
          submitted_message: message || null,
          submitted_at: result?.response?.created_at || new Date().toISOString(),
          response_id: result?.response?.id || null,
        },
      })
    }

    // Emit socket event
    const io = req.app.get('io');
    if (io) {
      if (result?.request?.requester_id) {
        io.to(`user:${result.request.requester_id}`).emit('blood:new_response', {
          request_id,
          donor_id: req.user.id,
          donor_name: req.user.name,
        });
      }
      io.emit('dashboard:refresh');
      io.emit('leaderboard:refresh');
    }

    return res.status(201).json({
      success: true,
      message: 'Response submitted successfully',
      data: { response: result.response },
    });
  } catch (error) {
    console.error('Respond to request error:', error);
    return res.status(error.message.includes('already') || error.message.includes('must register') ? 400 : 500).json({
      success: false,
      message: error.message || 'Failed to respond to request',
    });
  }
};

/**
 * GET /api/blood/history
 */
const getHistory = async (req, res) => {
  try {
    const history = await bloodService.getHistory(req.user.id);

    return res.status(200).json({
      success: true,
      data: history,
    });
  } catch (error) {
    console.error('Get history error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to get donation history',
    });
  }
};

/**
 * GET /api/blood/requests (public list of active requests)
 */
const getRequests = async (req, res) => {
  try {
    const { page = 1, limit = 20, city } = req.query;
    const requests = await bloodService.getActiveRequests(parseInt(page), parseInt(limit), city);

    return res.status(200).json({
      success: true,
      data: { requests },
    });
  } catch (error) {
    console.error('Get requests error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to get blood requests',
    });
  }
};

module.exports = { registerDonor, createRequest, getNearbyDonors, respond, getHistory, getRequests };
