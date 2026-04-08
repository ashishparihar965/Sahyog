const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const morgan = require('morgan')
const rateLimit = require('express-rate-limit')
const path = require('path')
const http = require('http')
const { Server } = require('socket.io')
require('dotenv').config()
const { verifyUserToken } = require('./utils/jwt')

const { initializeDatabase } = require('./config/db')

// Import routes
const authRoutes = require('./modules/auth/auth.routes')
const userRoutes = require('./modules/user/user.routes')
const adminRoutes = require('./modules/admin/admin.routes')
const bloodRoutes = require('./modules/blood/blood.routes')
const fundRoutes = require('./modules/fund/fund.routes')
const missingRoutes = require('./modules/missing/missing.routes')
const reportRoutes = require('./modules/report/report.routes')

const app = express()
const server = http.createServer(app)

// Render and similar platforms sit behind a reverse proxy.
// Required so express-rate-limit can read client IP from X-Forwarded-For safely.
app.set('trust proxy', 1)

const normalizeOrigin = (value) => {
  const raw = String(value || '').trim()
  if (!raw) return null

  try {
    return new URL(raw).origin
  } catch {
    return null
  }
}

const envOrigins = [
  ...(process.env.FRONTEND_URLS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL.trim()] : []),
]

const allowedOrigins = new Set(
  [
    'http://localhost:5173',
    'http://localhost:3000',
    'https://sahyog.ashparx.com',
    ...envOrigins,
  ]
    .map(normalizeOrigin)
    .filter(Boolean)
)

const isAllowedOrigin = (origin) => {
  // Allow non-browser clients (curl, health checks) without Origin header.
  if (!origin) return true
  const normalizedOrigin = normalizeOrigin(origin)
  return normalizedOrigin ? allowedOrigins.has(normalizedOrigin) : false
}

const corsOriginHandler = (origin, callback) => {
  if (isAllowedOrigin(origin)) {
    callback(null, true)
    return
  }

  callback(new Error(`CORS blocked for origin: ${origin}`))
}

// SOCKET.IO SETUP

const io = new Server(server, {
  cors: {
    origin: corsOriginHandler,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
})

// Socket.IO JWT authentication middleware
io.use((socket, next) => {
  const token = socket.handshake.auth?.token
  if (!token) return next(new Error('Authentication required'))

  try {
    const decoded = verifyUserToken(token)
    socket.userId = decoded.id
    socket.userEmail = decoded.email
    next()
  } catch (err) {
    return next(new Error('Invalid token'))
  }
})

// Socket.IO connection handler
io.on('connection', (socket) => {
  console.log(`⚡ Socket connected: ${socket.userId}`)
  socket.join(`user:${socket.userId}`)

  socket.on('disconnect', () => {
    console.log(`⚡ Socket disconnected: ${socket.userId}`)
  })
})

// Make io accessible in routes/controllers via req.app
app.set('io', io)

// ═══════════════════════════════════════════
// MIDDLEWARE
// ═══════════════════════════════════════════

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
)

app.use(
  cors({
    origin: corsOriginHandler,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
)

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'))
}

app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: {
    success: false,
    message: 'Too many requests. Please try again later.',
  },
})
app.use('/api/', limiter)

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: {
    success: false,
    message: 'Too many auth attempts. Please try again later.',
  },
})
app.use('/api/auth/', authLimiter)

app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')))

// ═══════════════════════════════════════════
// ROUTES
// ═══════════════════════════════════════════

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'SAHYOG backend is running',
  })
})

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'SAHYOG API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    database: app.locals.dbReady === false ? 'unavailable' : 'ready',
  })
})

app.use('/api/auth', authRoutes)
app.use('/api/user', userRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/blood', bloodRoutes)
app.use('/api/fund', fundRoutes)
app.use('/api/missing', missingRoutes)
app.use('/api/report', reportRoutes)

// ═══════════════════════════════════════════
// ERROR HANDLING
// ═══════════════════════════════════════════

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.url} not found`,
  })
})

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err)
  res.status(err.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message,
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
  })
})

// ═══════════════════════════════════════════
// SERVER STARTUP
// ═══════════════════════════════════════════

const PORT = process.env.PORT || 5000

const startServer = async () => {
  try {
    try {
      await initializeDatabase()
      app.locals.dbReady = true
    } catch (error) {
      const dbInfraIssue =
        error?.code === 'EAI_AGAIN' ||
        error?.code === 'ENOTFOUND' ||
        error?.code === 'ECONNREFUSED' ||
        error?.code === 'ETIMEDOUT'

      if (!dbInfraIssue || process.env.NODE_ENV === 'production') {
        throw error
      }

      app.locals.dbReady = false
      console.warn(
        'Database unavailable during startup. Booting backend in degraded development mode.'
      )
    }

    const startListening = (portToTry, attempt = 0) => {
      const maxAttempts = 20

      server.once('error', (error) => {
        const isAddressInUse = error?.code === 'EADDRINUSE'
        const isDevelopment = process.env.NODE_ENV !== 'production'

        if (isAddressInUse && isDevelopment && attempt < maxAttempts) {
          const nextPort = Number(portToTry) + 1
          console.warn(
            `Port ${portToTry} is already in use. Retrying on port ${nextPort}...`
          )
          startListening(nextPort, attempt + 1)
          return
        }

        console.error('Failed to bind server port:', error)
        process.exit(1)
      })

      server.listen(portToTry, () => {
        console.log(`SAHYOG API Server Running :-     
                    Port:        ${portToTry}                        
                    Environment: ${process.env.NODE_ENV}
                    API:         http://localhost:${portToTry}/api
                    Socket.IO:   Enabled ⚡
                `)
      })
    }

    startListening(PORT)
  } catch (error) {
    console.error('Failed to start server:', error)
    process.exit(1)
  }
}

startServer()

module.exports = { app, server, io }
