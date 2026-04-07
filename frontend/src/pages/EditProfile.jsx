import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  User,
  Mail,
  Phone,
  Building,
  Map,
  Home,
  Camera,
  Save,
} from 'lucide-react'
import { Card, Button, Spinner } from '../components/ui'
import { userAPI } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'

const MotionDiv = motion.div

export default function EditProfile() {
  const { user, updateUser } = useAuth()
  const [profile, setProfile] = useState({
    name: '',
    email: '',
    phone: '',
    city: '',
    state: '',
    address: '',
    avatar_url: '',
  })
  const [avatarFile, setAvatarFile] = useState(null)
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!avatarFile) {
      queueMicrotask(() => setAvatarPreviewUrl(''))
      return
    }

    const localUrl = URL.createObjectURL(avatarFile)
    queueMicrotask(() => setAvatarPreviewUrl(localUrl))
    return () => URL.revokeObjectURL(localUrl)
  }, [avatarFile])

  useEffect(() => {
    ;(async () => {
      try {
        const profileRes = await userAPI.getProfile()
        if (profileRes.data.success) {
          const u = profileRes.data.data.user
          setProfile({
            name: u.name || '',
            email: u.email || '',
            phone: u.phone || '',
            city: u.city || '',
            state: u.state || '',
            address: u.address || '',
            avatar_url: u.avatar_url || '',
          })
        }
      } catch {
        /* silent */
      }
      setLoading(false)
    })()
  }, [])

  const handleProfileSave = async () => {
    if (!profile.name.trim()) {
      toast.error('Name is required')
      return
    }

    setSaving(true)
    try {
      const payload = avatarFile ? new FormData() : {}

      const plainValues = {
        name: profile.name.trim(),
        email: profile.email.trim() || null,
        phone: profile.phone.trim() || null,
        city: profile.city.trim() || null,
        state: profile.state.trim() || null,
        address: profile.address.trim() || null,
      }

      if (payload instanceof FormData) {
        Object.entries(plainValues).forEach(([key, value]) => {
          if (value !== null && value !== undefined && value !== '') {
            payload.append(key, value)
          }
        })
        payload.append('avatar', avatarFile)
      } else {
        Object.assign(payload, plainValues)
      }

      const { data } = await userAPI.updateProfile(payload)
      if (data.success) {
        updateUser(data.data.user)
        setProfile((prev) => ({
          ...prev,
          avatar_url: data.data.user?.avatar_url || prev.avatar_url,
        }))
        setAvatarFile(null)
        toast.success('Profile updated successfully!')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile')
    }

    setSaving(false)
  }

  if (loading) return <Spinner size="lg" />

  const inputClass =
    'w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-surface text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all'

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="text-center">
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-text">
          Edit Profile
        </h1>
        <p className="text-text-secondary mt-1">Update your personal details</p>
      </div>

      <MotionDiv
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-5"
      >
        <Card hover={false}>
          <div className="flex items-center gap-4 mb-6">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-secondary to-secondary-dark flex items-center justify-center flex-shrink-0 overflow-hidden">
              {avatarPreviewUrl || profile.avatar_url ? (
                <img
                  src={avatarPreviewUrl || profile.avatar_url}
                  alt={profile.name || 'User'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="h-8 w-8 text-white" />
              )}
            </div>
            <div>
              <h2 className="font-heading font-bold text-lg text-text">
                {profile.name || 'Your Name'}
              </h2>
              <p className="text-sm text-text-secondary">
                {profile.email || 'Add your email'}
              </p>
              <p className="text-xs text-text-muted mt-0.5">
                Member since {user?.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}
              </p>
            </div>
          </div>

          <div className="mb-4 p-3 rounded-xl border border-border bg-surface-hover/40">
            <label className="block text-sm font-medium text-text mb-2">Profile Image</label>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-white text-sm text-text cursor-pointer hover:bg-surface-hover">
                <Camera className="h-4 w-4" />
                Upload Avatar
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                />
              </label>
              {avatarFile && (
                <span className="text-xs text-text-muted truncate">{avatarFile.name}</span>
              )}
            </div>
            <p className="text-xs text-text-muted mt-2">JPG, PNG or WEBP up to 3MB.</p>
          </div>

          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-text">Full Name *</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
                  <input
                    type="text"
                    value={profile.name}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                    placeholder="Your full name"
                    required
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-text">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
                  <input
                    type="email"
                    value={profile.email}
                    onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                    placeholder="you@example.com"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-text">Phone Number</label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
                <input
                  type="tel"
                  value={profile.phone}
                  onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-text">City</label>
                <div className="relative">
                  <Building className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
                  <input
                    type="text"
                    value={profile.city}
                    onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                    placeholder="Your city"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-text">State</label>
                <div className="relative">
                  <Map className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
                  <input
                    type="text"
                    value={profile.state}
                    onChange={(e) => setProfile({ ...profile, state: e.target.value })}
                    placeholder="Your state"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-text">Address</label>
              <div className="relative">
                <Home className="absolute left-3 top-3 h-4 w-4 text-text-muted" />
                <textarea
                  rows={2}
                  value={profile.address}
                  onChange={(e) => setProfile({ ...profile, address: e.target.value })}
                  placeholder="Your full address"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-surface text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all resize-none"
                />
              </div>
            </div>
          </div>

          <MotionDiv className="mt-6" whileTap={{ scale: 0.98 }}>
            <Button onClick={handleProfileSave} loading={saving} className="w-full" size="lg">
              <Save className="h-4 w-4" />
              Save Profile
            </Button>
          </MotionDiv>
        </Card>
      </MotionDiv>
    </div>
  )
}
