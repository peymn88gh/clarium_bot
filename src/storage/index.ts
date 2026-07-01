import fs from 'fs'
import path from 'path'
import type { UsersDB, UserRecord } from '../types'

const USERS_FILE  = path.resolve(__dirname, '../../data/users.json')
const PHOTOS_DIR  = path.resolve(__dirname, '../../data/photos')

function ensureDataDir(): void {
  const dir = path.dirname(USERS_FILE)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  if (!fs.existsSync(PHOTOS_DIR)) fs.mkdirSync(PHOTOS_DIR, { recursive: true })
}

export function loadUsers(): UsersDB {
  ensureDataDir()
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, JSON.stringify({}, null, 2))
    return {}
  }
  return JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8')) as UsersDB
}

function saveDB(db: UsersDB): void {
  fs.writeFileSync(USERS_FILE, JSON.stringify(db, null, 2))
}

export function getUser(telegramId: number): UserRecord | null {
  const db = loadUsers()
  return db[String(telegramId)] ?? null
}

export function upsertUser(user: UserRecord): void {
  const db = loadUsers()
  db[String(user.telegramId)] = user
  saveDB(db)
}

export function savePhoto(
  telegramId: number,
  requestId: string,
  type: 'front' | 'side' | 'after',
  buffer: Buffer
): string {
  ensureDataDir()
  const filename = `${telegramId}_${requestId}_${type}.jpg`
  const filepath = path.join(PHOTOS_DIR, filename)
  fs.writeFileSync(filepath, buffer)
  return filepath
}
