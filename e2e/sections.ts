import type { Page } from '@playwright/test'

/** Opens a section from the menu, by its name in the address */
export const section = (page: Page, id: string) => page.getByRole('navigation').locator(`a[href="#${id}"]`).click()
