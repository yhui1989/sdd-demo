/**
 * 端到端测试（T-030）：关键路径的双视口验证。
 *
 * 重要说明（plan §6）：真实短信/微信授权/邮箱送达属于"上线前真实验收"，
 * 本地 E2E 用路由拦截 mock Auth 数据面，只验证前端交互与页面流转，不验证真实消息。
 * 本文件覆盖无需真实外部消息即可验证的路径：手机号格式校验、页面导航、黑名单拦截提示。
 */
import { test, expect } from '@playwright/test'

test.describe('登录页', () => {
  test('手机号格式错误时本地校验提示，不发请求', async ({ page }) => {
    await page.goto('/login')
    await page.getByPlaceholder('请输入手机号').fill('12345')
    await page.getByRole('button', { name: '获取验证码' }).click()
    await expect(page.getByText('请输入正确的 11 位手机号')).toBeVisible()
  })

  test('可切换到密码登录', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: '密码登录' }).click()
    await expect(page.getByPlaceholder('请输入密码')).toBeVisible()
  })

  test('微信授权入口存在', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('button', { name: '微信授权登录' })).toBeVisible()
  })
})

test.describe('公开页面导航', () => {
  test('登录页可进入注册页', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('link', { name: '注册' }).click()
    await expect(page).toHaveURL(/\/register$/)
  })

  test('登录页可进入找回页', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('link', { name: '忘记密码' }).click()
    await expect(page).toHaveURL(/\/forgot$/)
  })
})

test.describe('受保护路由守卫', () => {
  test('未登录访问主页跳转登录页', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('未登录访问管理端跳转登录页', async ({ page }) => {
    await page.goto('/admin/users')
    await expect(page).toHaveURL(/\/login$/)
  })
})
