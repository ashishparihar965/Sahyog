const { query } = require('../config/db')
const notificationService = require('../modules/notification/notification.service')
const { isFirebaseAdminConfigured, sendMulticastPush } = require('../config/firebase-admin')

const getUserFcmTokens = async (userId) => {
  const result = await query(
    `SELECT token FROM user_fcm_tokens
     WHERE user_id = $1 AND is_active = true
     ORDER BY last_seen_at DESC`,
    [userId]
  )

  return result.rows.map((row) => row.token)
}

const upsertUserFcmToken = async (userId, token, metadata = {}) => {
  if (!token) {
    throw new Error('FCM token is required')
  }

  const { platform = 'web', device_id = null } = metadata

  const result = await query(
    `INSERT INTO user_fcm_tokens (user_id, token, platform, device_id, is_active, last_seen_at)
     VALUES ($1, $2, $3, $4, true, NOW())
     ON CONFLICT (token) DO UPDATE SET
       user_id = EXCLUDED.user_id,
       platform = EXCLUDED.platform,
       device_id = EXCLUDED.device_id,
       is_active = true,
       last_seen_at = NOW(),
       updated_at = NOW()
     RETURNING *`,
    [userId, token, platform, device_id]
  )

  return result.rows[0]
}

const deactivateUserFcmToken = async (userId, token) => {
  if (!token) return null

  const result = await query(
    `UPDATE user_fcm_tokens
     SET is_active = false, updated_at = NOW()
     WHERE user_id = $1 AND token = $2
     RETURNING *`,
    [userId, token]
  )

  return result.rows[0] || null
}

const isUserOnline = (io, userId) => {
  if (!io || !userId) return false
  const room = io.sockets.adapter.rooms.get(`user:${userId}`)
  return !!room && room.size > 0
}

const deliverNotificationToUser = async ({
  io,
  userId,
  type,
  title,
  message,
  data = {},
  event = 'notification:new',
}) => {
  if (!userId) {
    throw new Error('userId is required')
  }

  const record = await notificationService.createNotification(
    userId,
    type,
    title,
    message,
    data
  )

  const online = isUserOnline(io, userId)
  let delivery = 'stored'

  if (online && io) {
    io.to(`user:${userId}`).emit(event, {
      ...record,
      delivery: 'socket',
    })
    delivery = 'socket'
    return { record, delivery }
  }

  const tokens = await getUserFcmTokens(userId)
  if (!tokens.length) {
    return { record, delivery }
  }

  if (!isFirebaseAdminConfigured()) {
    return { record, delivery: 'stored' }
  }

  const response = await sendMulticastPush({
    tokens,
    notification: { title, body: message },
    data: {
      notificationId: record.id,
      type,
      title,
      message,
      ...data,
    },
  })

  delivery = 'fcm'
  return { record, delivery, response }
}

const deliverNotificationToUsers = async ({ io, userIds = [], ...payload }) => {
  const results = []
  const uniqueUserIds = [...new Set(userIds.filter(Boolean))]
  for (const userId of uniqueUserIds) {
    results.push(await deliverNotificationToUser({ io, userId, ...payload }))
  }
  return results
}

const toFiniteCoordinate = (value) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const getNearbyBloodAlertUserIds = async ({
  latitude,
  longitude,
  excludeUserId,
  radiusKm = 50,
}) => {
  const lat = toFiniteCoordinate(latitude)
  const lng = toFiniteCoordinate(longitude)
  if (lat === null || lng === null) return []

  const radiusMeters = Number(radiusKm) * 1000
  const result = await query(
    `SELECT DISTINCT u.id
     FROM users u
     LEFT JOIN user_settings us ON us.user_id = u.id
     WHERE 1=1
       AND ($3::uuid IS NULL OR u.id <> $3)
       AND COALESCE(us.blood_alerts, true) = true
       AND u.location IS NOT NULL
       AND ST_DWithin(
         u.location,
         ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
         $4
       )
       AND ST_DWithin(
         u.location,
         ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
         LEAST(COALESCE(us.alert_radius_km, 50), $5) * 1000
       )`,
    [
      lng,
      lat,
      excludeUserId || null,
      radiusMeters,
      Number(radiusKm),
    ]
  )

  return result.rows.map((row) => row.id)
}

const getNearbyMissingAlertUserIds = async ({
  latitude,
  longitude,
  excludeUserId,
  radiusKm = 10,
}) => {
  const lat = toFiniteCoordinate(latitude)
  const lng = toFiniteCoordinate(longitude)
  if (lat === null || lng === null) return []

  const radiusMeters = Number(radiusKm) * 1000
  const result = await query(
    `SELECT DISTINCT u.id
     FROM users u
     LEFT JOIN user_settings us ON us.user_id = u.id
     WHERE 1=1
       AND ($3::uuid IS NULL OR u.id <> $3)
       AND COALESCE(us.missing_alerts, true) = true
       AND u.location IS NOT NULL
       AND ST_DWithin(
         u.location,
         ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
         $4
       )
       AND ST_DWithin(
         u.location,
         ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
         LEAST(COALESCE(us.alert_radius_km, 25), $5) * 1000
       )`,
    [
      lng,
      lat,
      excludeUserId || null,
      radiusMeters,
      Number(radiusKm),
    ]
  )

  return result.rows.map((row) => row.id)
}

const getNearbyFundAlertUserIds = async ({
  latitude,
  longitude,
  sourceUserId,
  excludeUserId,
  radiusKm = 50,
}) => {
  let lat = toFiniteCoordinate(latitude)
  let lng = toFiniteCoordinate(longitude)

  if ((lat === null || lng === null) && sourceUserId) {
    const sourceUser = await query(
      `SELECT ST_Y(location::geometry) AS latitude, ST_X(location::geometry) AS longitude
       FROM users
       WHERE id = $1 AND location IS NOT NULL`,
      [sourceUserId]
    )

    if (sourceUser.rows.length > 0) {
      lat = toFiniteCoordinate(sourceUser.rows[0].latitude)
      lng = toFiniteCoordinate(sourceUser.rows[0].longitude)
    }
  }

  if (lat === null || lng === null) return []

  const radiusMeters = Number(radiusKm) * 1000
  const result = await query(
    `SELECT DISTINCT u.id
     FROM users u
     LEFT JOIN user_settings us ON us.user_id = u.id
     WHERE 1=1
       AND ($3::uuid IS NULL OR u.id <> $3)
       AND COALESCE(us.fund_alerts, true) = true
       AND u.location IS NOT NULL
       AND ST_DWithin(
         u.location,
         ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
         $4
       )
       AND ST_DWithin(
         u.location,
         ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
         LEAST(COALESCE(us.alert_radius_km, 50), $5) * 1000
       )`,
    [
      lng,
      lat,
      excludeUserId || null,
      radiusMeters,
      Number(radiusKm),
    ]
  )

  return result.rows.map((row) => row.id)
}

module.exports = {
  getUserFcmTokens,
  upsertUserFcmToken,
  deactivateUserFcmToken,
  isUserOnline,
  deliverNotificationToUser,
  deliverNotificationToUsers,
  getNearbyBloodAlertUserIds,
  getNearbyMissingAlertUserIds,
  getNearbyFundAlertUserIds,
}