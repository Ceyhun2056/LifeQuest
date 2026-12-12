import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const password = 'Local test fixture password'

async function registerAndSignIn(page: Page) {
  const email = `journey-${randomUUID().replaceAll('-', '').slice(0, 20)}@example.com`
  await page.goto('/')
  await expect(page).toHaveURL(/\/sign-in$/)
  await page.getByRole('link', { name: 'New to LifeQuest? Create an account' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page).toHaveURL(/\/sign-in$/)
  await signIn(page, email)
  return email
}

async function signIn(page: Page, email: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()
}

function nav(page: Page, name: 'Dashboard' | 'Quests' | 'Questlines') {
  return page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name, exact: true })
}

test('registers, completes a quest, and keeps the earned XP after signing in again', async ({ page }) => {
  const email = await registerAndSignIn(page)
  await expect(page.getByText('0 / 100 XP', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: '+ New quest', exact: true }).filter({ visible: true }).first().click()
  await page.getByLabel('Title', { exact: true }).fill('Review chapter three')
  await page.getByRole('button', { name: 'hard', exact: true }).click()
  await page.getByRole('button', { name: 'Create quest', exact: true }).click()
  await page.getByRole('link', { name: /Review chapter three/ }).click()
  await page.getByRole('link', { name: 'Edit quest' }).click()
  await page.getByLabel('Title', { exact: true }).fill('Review chapters three and four')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Review chapters three and four' })).toBeVisible()

  await nav(page, 'Questlines').click()
  await page.getByRole('link', { name: '+ New questline' }).click()
  await page.getByLabel('Title', { exact: true }).fill('Exam prep')
  await page.getByRole('checkbox', { name: 'Review chapters three and four' }).check()
  await page.getByRole('button', { name: 'Create questline', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Exam prep' })).toBeVisible()

  await nav(page, 'Dashboard').click()
  await page.getByRole('checkbox', { name: 'Mark "Review chapters three and four" complete' }).click()
  await expect(page.getByText('50 / 100 XP', { exact: true })).toBeVisible()
  await expect(page.getByText('1 of 1 quests complete', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page).toHaveURL(/\/sign-in$/)
  await signIn(page, email)
  await expect(page.getByText('50 / 100 XP', { exact: true })).toBeVisible()
  await nav(page, 'Quests').click()
  await page.getByRole('button', { name: 'Completed', exact: true }).click()
  await expect(page.getByRole('link', { name: /Review chapters three and four/ })).toBeVisible()
})

test('reviews a sample draft and saves only the selected quests', async ({ page }) => {
  await registerAndSignIn(page)
  let providerRequests = 0
  await page.route('**/api/ai/questline-drafts', async (route) => {
    providerRequests++
    await route.abort()
  })

  await page.getByRole('link', { name: 'Generate questline', exact: true }).click()
  await page.getByRole('button', { name: 'Open sample draft' }).click()
  await expect(page.getByRole('heading', { name: 'Review sample draft' })).toBeVisible()
  await page.getByLabel('Questline title').fill('My study plan')
  await page.getByRole('region', { name: 'Quest 1', exact: true }).getByLabel('Quest title').fill('Read the notes')
  await page.getByRole('button', { name: 'Remove quest 2' }).click()
  await page.getByRole('button', { name: '+ Add quest' }).click()
  await page.getByRole('region', { name: 'Quest 3', exact: true }).getByLabel('Quest title').fill('Review mistakes')
  await page.getByRole('button', { name: 'Save questline · 3 quests', exact: true }).click()

  await expect(page).toHaveURL(/\/questlines\/\d+$/)
  await expect(page.getByRole('heading', { name: 'My study plan' })).toBeVisible()
  const steps = page.getByRole('region', { name: 'Questline steps' })
  await expect(steps.getByText('Read the notes', { exact: true })).toBeVisible()
  await expect(steps.getByText('Review mistakes', { exact: true })).toBeVisible()
  await expect(steps.getByText('Practice confidence intervals', { exact: true })).toHaveCount(0)
  expect(providerRequests).toBe(0)
})

test('shows journal progress and restores the chosen character across sessions', async ({ page, request }) => {
  const email = `journal-${randomUUID()}@example.com`
  const registered = await request.post('/auth/register', { data: { email, password } })
  expect(registered.status()).toBe(201)
  await page.goto('/sign-in')
  await signIn(page, email)
  await page.getByRole('link', { name: /Choose (your )?character/ }).click()
  await page.getByText('Stargazer', { exact: true }).click()
  await expect(page.getByRole('radio', { name: /Stargazer/ })).toBeChecked()
  await expect(page.getByAltText('Stargazer on Willow Trail')).toBeVisible()
  await page.getByRole('button', { name: 'Choose Stargazer' }).click()
  await expect(page.getByAltText('Stargazer and a companion on Willow Trail')).toBeVisible()

  await page.getByRole('link', { name: '+ New quest', exact: true }).filter({ visible: true }).first().click()
  await page.getByLabel('Title', { exact: true }).fill('Read the project proposal')
  await page.getByRole('button', { name: 'hard', exact: true }).click()
  await page.getByRole('button', { name: 'Create quest', exact: true }).click()
  await nav(page, 'Dashboard').click()
  await page.getByRole('checkbox', { name: 'Mark "Read the project proposal" complete' }).click()
  await expect(page.getByText('50 / 100 XP', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Open adventure journal' }).click()
  await expect(page.getByRole('heading', { name: 'Adventure journal' })).toBeVisible()
  await expect(page.getByText('1 completed', { exact: true })).toBeVisible()
  await expect(page.getByText('1 day', { exact: true })).toBeVisible()
  await expect(page.getByText('50 XP', { exact: true })).toBeVisible()
  await expect(page.getByText('Read the project proposal', { exact: true })).toBeVisible()

  await nav(page, 'Dashboard').click()
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await signIn(page, email)
  await expect(page.getByAltText('Stargazer and a companion on Willow Trail')).toBeVisible()
})

test('opens a static level-up postcard when reduced motion is enabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await registerAndSignIn(page)
  for (const title of ['First challenge', 'Second challenge']) {
    await page.getByRole('link', { name: '+ New quest', exact: true }).filter({ visible: true }).first().click()
    await page.getByLabel('Title', { exact: true }).fill(title)
    await page.getByRole('button', { name: 'hard', exact: true }).click()
    await page.getByRole('button', { name: 'Create quest', exact: true }).click()
    await nav(page, 'Dashboard').click()
    await page.getByRole('checkbox', { name: `Mark "${title}" complete` }).click()
    await expect(page.getByRole('checkbox', { name: `${title} completed` })).toBeChecked()
  }

  const postcard = page.getByRole('dialog', { name: 'Level up!' })
  await expect(postcard.getByText('Trailkeeper reached Level 2.')).toBeVisible()
  await expect(postcard).toHaveCSS('animation-name', 'none')
  await postcard.getByRole('button', { name: 'Keep exploring' }).click()
  await expect(postcard).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Level 2' })).toBeVisible()
})
