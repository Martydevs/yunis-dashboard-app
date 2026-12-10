export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  return { user: await getCurrentUser(event) }
})
