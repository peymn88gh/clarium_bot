import 'dotenv/config'
import { Bot, session } from 'grammy'
import { conversations, createConversation } from '@grammyjs/conversations'
import { mainConversation } from './conversations/main'
import { getUser } from './storage'
import type { MyContext, SessionData } from './types'

const token = process.env.TELEGRAM_BOT_TOKEN
if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set')

const bot = new Bot<MyContext>(token)

// Sessions are required by the conversations plugin
bot.use(session({ initial: (): SessionData => ({}) }))
bot.use(conversations())
bot.use(createConversation(mainConversation))

// ── Commands ────────────────────────────────────────────────────────────────

bot.command('start', async (ctx) => {
  await ctx.conversation.exit()          // exit any stuck conversation
  await ctx.conversation.enter('mainConversation')
})

bot.command('status', async (ctx) => {
  const id   = ctx.from?.id
  if (!id) return

  const user = getUser(id)
  if (!user) {
    await ctx.reply('You have not started yet. Send /start to begin.')
    return
  }

  const remaining = Math.max(0, 2 - user.requestCount)
  await ctx.reply(
    `👤 *${user.name}*\n` +
    `📞 ${user.phone}\n` +
    `📊 Analyses used: ${user.requestCount} / 2\n` +
    `✅ Remaining: ${remaining}`,
    { parse_mode: 'Markdown' }
  )
})

bot.command('help', async (ctx) => {
  await ctx.reply(
    '*CLARIUM Aesthetic Advisor*\n\n' +
    'This bot provides AI-powered facial analysis for aesthetic filler planning.\n\n' +
    '*How it works:*\n' +
    '1. Share your phone number\n' +
    '2. Send a front-facing photo\n' +
    '3. Send a side (lateral) photo\n' +
    '4. Choose the treatment zones\n' +
    '5. Receive a clinical analysis report\n\n' +
    '*Commands:*\n' +
    '/start — begin a new analysis\n' +
    '/status — check remaining analyses\n' +
    '/help — show this message\n\n' +
    '_Each account has 2 complimentary analyses._',
    { parse_mode: 'Markdown' }
  )
})

// Catch-all: prompt users who message outside a conversation
bot.on('message', async (ctx) => {
  await ctx.reply('Send /start to begin a new analysis, or /help for instructions.')
})

bot.catch((err) => {
  const ctx = err.ctx
  console.error(`Error for update ${ctx.update.update_id}:`, err.error)
})

bot.start({ onStart: () => console.log('CLARIUM bot is running.') })
