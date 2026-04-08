const userService = require('./user.service')
const { uploadUserAvatar } = require('../../services/r2.service')

/**
 * GET /api/user/profile
 */
const getProfile = async (req, res) => {
  try {
    const user = await userService.getProfile(req.user.id)
    const [stats, communityStats] = await Promise.all([
      userService.getUserStats(req.user.id),
      userService.getCommunityStats(),
    ])

    return res.status(200).json({
      success: true,
      data: { user, stats, community_stats: communityStats },
    })
  } catch (error) {
    console.error('Get profile error:', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to get profile',
    })
  }
}

/**
 * PUT /api/user/update
 */
const updateProfile = async (req, res) => {
  try {
    const payload = { ...req.body }
    if (req.file) {
      payload.avatar_url = await uploadUserAvatar(req.file)
    }

    if (payload.latitude !== undefined && payload.longitude !== undefined) {
      payload.latitude = parseFloat(payload.latitude)
      payload.longitude = parseFloat(payload.longitude)
    }

    const user = await userService.updateProfile(req.user.id, payload)

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: { user },
    })
  } catch (error) {
    console.error('Update profile error:', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to update profile',
    })
  }
}

/**
 * GET /api/user/leaderboard
 */
const getLeaderboard = async (req, res) => {
  try {
    const { limit = 20 } = req.query
    const users = await userService.getLeaderboard(parseInt(limit))

    return res.status(200).json({
      success: true,
      data: { users },
    })
  } catch (error) {
    console.error('Leaderboard error:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to load leaderboard',
    })
  }
}

/**
 * GET /api/user/community-stats/active
 */
const getActiveCommunityStats = async (req, res) => {
  try {
    const stats = await userService.getActiveCommunityStats()

    return res.status(200).json({
      success: true,
      data: { stats },
    })
  } catch (error) {
    console.error('Active community stats error:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to load active community stats',
    })
  }
}

/**
 * GET /api/user/settings
 */
const getSettings = async (req, res) => {
  try {
    const settings = await userService.getSettings(req.user.id)
    return res.status(200).json({
      success: true,
      data: { settings },
    })
  } catch (error) {
    console.error('Get settings error:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to load settings',
    })
  }
}

/**
 * PUT /api/user/settings
 */
const updateSettings = async (req, res) => {
  try {
    const settings = await userService.updateSettings(req.user.id, req.body)
    return res.status(200).json({
      success: true,
      message: 'Settings updated',
      data: { settings },
    })
  } catch (error) {
    console.error('Update settings error:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to update settings',
    })
  }
}

/**
 * POST /api/user/fcm-token
 */
const saveFcmToken = async (req, res) => {
  try {
    const { token, platform = 'web', device_id = null } = req.body

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'FCM token is required',
      })
    }

    const savedToken = await userService.saveFcmToken(req.user.id, token, {
      platform,
      device_id,
    })

    return res.status(200).json({
      success: true,
      message: 'FCM token saved',
      data: { token: savedToken },
    })
  } catch (error) {
    console.error('Save FCM token error:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to save FCM token',
    })
  }
}

/**
 * DELETE /api/user/fcm-token
 */
const removeFcmToken = async (req, res) => {
  try {
    const { token } = req.body
    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'FCM token is required',
      })
    }

    await userService.removeFcmToken(req.user.id, token)
    return res.status(200).json({
      success: true,
      message: 'FCM token removed',
    })
  } catch (error) {
    console.error('Remove FCM token error:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to remove FCM token',
    })
  }
}

module.exports = {
  getProfile,
  updateProfile,
  getActiveCommunityStats,
  getLeaderboard,
  getSettings,
  updateSettings,
  saveFcmToken,
  removeFcmToken,
}
