import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const password = 'Local test fixture password'

async function registerAndSignIn(page: Page) {
  const email = `journey-${randomUUID().replaceAll('-', '').slice(0, 20)}@example.com`
  await page.goto('/')
  await expect(page).toHaveURL(/\/sign-in$/)
  await page.getByRole('link', { name: 'New to LifeQuest? Create an account' }).click()
  // Wait for the registration form before filling fields shared with sign-in.
  await expect(page.getByLabel('Confirm password', { exact: true })).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page).toHaveURL(/\/sign-in$/)
  await signIn(page, email)
  return email
}

async function signIn(page: Page, email: string, destination = 'Dashboard') {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: destination, exact: true })).toBeVisible()
}

function nav(page: Page, name: 'Dashboard' | 'Quests' | 'Questlines' | 'Weekly planner' | 'Achievements') {
  return page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name, exact: true })
}

function accountMenu(page: Page) {
  return page.getByRole('button', { name: 'Account menu', exact: true })
}

async function revealAccountMenu(page: Page) {
  const trigger = accountMenu(page)
  if (await trigger.isVisible()) await trigger.click()
}

async function openSettings(page: Page) {
  await revealAccountMenu(page)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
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
  await expect(page.locator('.quest-awarded-xp')).toHaveText('+50 XP')
  await expect(page.locator('.quest-just-completed input')).toHaveCSS('animation-name', 'quest-check-stamp')
  await expect(page.getByRole('progressbar', { name: 'XP toward level 2' })).toHaveAttribute('aria-valuenow', '50')
  const badgeLink = page.getByRole('link', { name: 'View badge First Quest' })
  await expect(badgeLink).toBeVisible()
  await expect(page.getByText('1 of 1 quests complete', { exact: true })).toBeVisible()
  await badgeLink.click()
  await expect(page.locator('#achievement-first-quest')).toBeFocused()
  await nav(page, 'Dashboard').click()

  await revealAccountMenu(page)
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
  await revealAccountMenu(page)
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
  await revealAccountMenu(page)
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await signIn(page, email)
  await expect(page.getByAltText('Stargazer and a companion on Willow Trail')).toBeVisible()
})

test('centers the level-up postcard and keeps its button reachable', async ({ page }, testInfo) => {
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
  if (testInfo.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 360 })

  const bounds = await postcard.boundingBox()
  const viewport = page.viewportSize()
  if (!bounds || !viewport) throw new Error('Missing level-up dialog or viewport bounds')
  expect(bounds.x).toBeGreaterThanOrEqual(15)
  expect(bounds.y).toBeGreaterThanOrEqual(15)
  expect(Math.abs(bounds.x * 2 + bounds.width - viewport.width)).toBeLessThan(2)
  expect(Math.abs(bounds.y * 2 + bounds.height - viewport.height)).toBeLessThan(2)

  const dismiss = postcard.getByRole('button', { name: 'Keep exploring' })
  await expect(dismiss).toBeInViewport({ ratio: 1 })
  await dismiss.click()
  await expect(postcard).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Level 2' })).toBeVisible()
})

test('reschedules a recurring quest and sees its next occurrence and weekly XP', async ({ page }) => {
  await registerAndSignIn(page)
  const due = await page.evaluate(() => {
    const now = new Date()
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    return `${local.toISOString().slice(0, 10)}T16:30`
  })
  await page.getByRole('link', { name: '+ New quest', exact: true }).filter({ visible: true }).first().click()
  await page.getByLabel('Title', { exact: true }).fill('Weekly reading')
  await page.getByLabel('Deadline').fill(due)
  await page.getByRole('button', { name: 'Weekly', exact: true }).click()
  await page.getByRole('button', { name: 'Create quest', exact: true }).click()
  await expect(page).toHaveURL(/\/quests$/)
  await nav(page, 'Weekly planner').click()
  await expect(page.getByRole('heading', { name: 'Weekly recap' })).toBeVisible()
  await page.getByRole('button', { name: 'Move Weekly reading to tomorrow' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Moved to' })).toBeVisible()
  await expect(page.getByText('No quests due on this day.')).toBeVisible()
  await page.getByRole('region', { name: 'Upcoming deadlines' }).getByRole('button').nth(1).click()
  await expect(page.getByRole('link', { name: 'Weekly reading' })).toBeVisible()

  await nav(page, 'Dashboard').click()
  await page.getByRole('checkbox', { name: 'Mark "Weekly reading" complete' }).click()
  await expect(page.getByRole('checkbox', { name: 'Weekly reading completed' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Mark "Weekly reading" complete' })).toBeVisible()
  await nav(page, 'Weekly planner').click()
  const recap = page.getByRole('region', { name: 'Weekly recap' })
  await expect(recap.getByText('25', { exact: true })).toBeVisible()
})

test('edits a template and persists an earned reward, theme, and motion setting', async ({ page }) => {
  const email = await registerAndSignIn(page)
  await nav(page, 'Questlines').click()
  await page.getByRole('link', { name: 'Browse templates' }).click()
  await page.getByRole('link', { name: 'Use template: Study for an exam' }).click()
  await page.getByLabel('Questline title').fill('Exam trail')
  const firstStep = page.getByRole('region', { name: 'Quest 1', exact: true })
  await firstStep.getByLabel('Quest title').fill('Read the course outline')
  await firstStep.getByLabel('Mark as a milestone').check()
  await page.getByRole('button', { name: 'Save questline · 3 quests' }).click()
  await expect(page.getByRole('heading', { name: 'Exam trail' })).toBeVisible()
  const steps = page.getByRole('region', { name: 'Questline steps' })
  await expect(steps.getByText('Read the course outline')).toBeVisible()
  await expect(steps.getByText('★ Milestone', { exact: true })).toHaveCount(2)

  await openSettings(page)
  await page.getByRole('button', { name: 'Moonlit Trail' }).click()
  await expect(page.locator('.account-appearance')).toHaveAttribute('data-theme', 'moonlit')
  await page.getByRole('button', { name: 'Reduce animations' }).click()
  await expect(page.locator('.account-appearance')).toHaveAttribute('data-motion', 'reduced')

  await nav(page, 'Dashboard').click()
  await expect(page.getByAltText('Trailkeeper on Moonlit Trail')).toBeVisible()
  await expect(page.locator('.trail-idle')).toHaveCSS('animation-name', 'none')
  for (const title of ['Read the course outline', 'Solve a timed practice set', 'Review mistakes and weak topics']) {
    await page.getByRole('checkbox', { name: `Mark "${title}" complete` }).click()
    await expect(page.getByRole('checkbox', { name: `${title} completed` })).toBeChecked()
  }

  await nav(page, 'Questlines').click()
  await page.getByRole('link', { name: 'Open questline: Exam trail' }).click()
  await expect(page.getByRole('heading', { name: 'Questline completed' })).toBeVisible()
  const mapView = page.getByRole('link', { name: 'Map view', exact: true })
  if (await mapView.isVisible()) await mapView.click()
  await expect(page.locator('.line-map-segments')).toBeVisible()
  await expect(page.locator('.line-map-segments path')).toHaveCount(2)
  await expect(page.locator('.line-map-segments path').first()).toHaveCSS('animation-name', 'none')
  await expect(page.locator('.line-map .line-finish')).toBeVisible()
  await nav(page, 'Achievements').click()
  await page.getByRole('button', { name: 'Equip Profile frame' }).click()
  await expect(page.locator('.account-appearance')).toHaveAttribute('data-cosmetic', 'frame')
  await openSettings(page)
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await signIn(page, email, 'Settings')
  await nav(page, 'Dashboard').click()
  await expect(page.getByAltText('Trailkeeper on Moonlit Trail')).toBeVisible()
  await expect(page.locator('.account-appearance')).toHaveAttribute('data-cosmetic', 'frame')
  await expect(page.locator('.account-appearance')).toHaveAttribute('data-motion', 'reduced')
})

test('shows a quill during a live draft request and reveals the returned editable steps', async ({ page }) => {
  await registerAndSignIn(page)
  let finishDraft!: () => void
  const waitForRelease = new Promise<void>((resolve) => { finishDraft = resolve })
  await page.route('**/api/ai/questline-drafts', async (route) => {
    await waitForRelease
    await route.fulfill({ json: {
      title: 'Exam trail',
      goal: 'Prepare for the exam',
      quests: [{ title: 'Read the notes', due_date: '', difficulty: 'easy', description: 'Summarize the chapter.' }],
    } })
  })
  await page.getByRole('link', { name: 'Generate questline', exact: true }).click()
  await page.getByRole('textbox', { name: 'Goal', exact: true }).fill('Prepare for the exam')
  await page.getByRole('button', { name: 'Generate draft', exact: true }).click()
  try {
    await expect(page.getByRole('status').filter({ hasText: 'Creating your draft' })).toBeVisible()
    await expect(page.locator('.draft-quill')).toHaveCSS('animation-name', 'draft-quill-write')
  } finally {
    finishDraft()
  }
  await expect(page.getByRole('heading', { name: 'Review AI draft' })).toBeVisible()
  const step = page.getByRole('region', { name: 'Quest 1' })
  await expect(step).toHaveCSS('animation-name', 'draft-rows-reveal')
  await expect(step.getByLabel('Quest title')).toHaveValue('Read the notes')
  await step.getByLabel('Quest title').fill('Summarize the notes')
  await expect(step.getByLabel('Quest title')).toHaveValue('Summarize the notes')
  await page.getByRole('button', { name: 'Save questline · 1 quest' }).click()
  await expect(page.getByRole('heading', { name: 'Exam trail' })).toBeVisible()
  const mapView = page.getByRole('link', { name: 'Map view', exact: true })
  if (await mapView.isVisible()) await mapView.click()
  await expect(page.locator('.line-current-flag')).toBeVisible()
  await expect(page.locator('.line-current-flag')).toHaveCSS('animation-name', 'trail-pass-flag')
})

test('shows a seven-step map and completes a quest from Dashboard View all', async ({ page }, testInfo) => {
  await registerAndSignIn(page)
  if (testInfo.project.name === 'mobile') {
    await page.setViewportSize({ width: 320, height: 720 })
    await expect(nav(page, 'Weekly planner').getByText('Planner', { exact: true })).toBeVisible()
    await expect(nav(page, 'Achievements').getByText('Badges', { exact: true })).toBeVisible()
    const bottomNav = page.getByRole('navigation', { name: 'Main navigation' })
    await expect(bottomNav.getByRole('link')).toHaveCount(5)
    await expect(bottomNav.getByRole('link', { name: 'Settings' })).toHaveCount(0)
    const trigger = accountMenu(page)
    await expect(trigger).toHaveCSS('width', '44px')
    await expect(trigger).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('banner').getByRole('link', { name: '+ New quest', exact: true })).toBeInViewport({ ratio: 1 })
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await trigger.click()
    await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('link', { name: 'Choose character', exact: true })).toHaveCSS('min-height', '44px')
    await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toHaveCSS('min-height', '44px')
    await page.keyboard.press('Escape')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(trigger).toBeFocused()
    await trigger.click()
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  }

  const quests = Array.from({ length: 7 }, (_, index) => ({
    title: `Study topic ${index + 1}`, due_date: '', difficulty: 'easy', description: '',
  }))
  await page.route('**/api/ai/questline-drafts', (route) => route.fulfill({
    json: { title: 'Seven-step study plan', goal: 'Prepare for the quiz', quests },
  }))
  await page.getByRole('link', { name: 'Generate questline', exact: true }).click()
  await page.getByRole('textbox', { name: 'Goal', exact: true }).fill('Prepare for the quiz')
  await page.getByRole('button', { name: 'Generate draft', exact: true }).click()
  await page.getByRole('button', { name: 'Save questline · 7 quests' }).click()
  const map = page.getByRole('figure', { name: 'Questline map' })
  await expect(map).toBeVisible()
  await expect(map.locator('.line-marker')).toHaveCount(7)
  await expect(map.locator('.line-map-art').last().locator('.line-marker').last()).toHaveText('7')
  await page.getByRole('link', { name: 'List view', exact: true }).click()
  await expect(map).toHaveCount(0)
  await page.getByRole('link', { name: 'Map view', exact: true }).click()
  await expect(map).toBeVisible()

  await nav(page, 'Dashboard').click()
  await page.getByRole('link', { name: 'View all', exact: true }).click()
  await page.getByRole('button', { name: 'Mark "Study topic 1" complete' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Study topic 1 completed. Earned 10 XP.' })).toBeVisible()
  await page.getByRole('button', { name: 'Completed', exact: true }).click()
  await expect(page.getByRole('link', { name: /Study topic 1/ })).toBeVisible()
  await nav(page, 'Dashboard').click()
  await expect(page.getByText('10 / 100 XP', { exact: true })).toBeVisible()
})
