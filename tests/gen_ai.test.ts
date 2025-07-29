import { test } from '@playwright/test';
import { DashboardPage } from '../pages/home_invoice';
// import { clickAndVerifyDomChange } from './clickAndDetectDomChange';

test('navigate to home page and perform login', async ({ page }) => {
  test.setTimeout(300000);
  const dashboard = new DashboardPage(page);
  const helper = dashboard.helper;

  try {
    // Navigate to login page
    await page.goto('https://ecqg-test.fa.us2.oraclecloud.com/');

    // Fill username and password
    await helper.fillText(dashboard.USER, 'arjun.gurunathan@cognizant.com');
    await helper.fillText(dashboard.PASSWORD, 'Casio009*');

    // Click login button
    await helper.click(dashboard.LOGIN);

    // Wait for menu to confirm successful login
    await helper.findLocator(dashboard.MENU);

    // Open menu and navigate to Payables → Invoice
    await helper.click(dashboard.MENU);
    await helper.click(dashboard.PAYABLES);
    await helper.click(dashboard.INVOICE);
    await page.waitForTimeout(500);

    // Create invoice flow
    await helper.dblclick(dashboard.CREATE_INVOICE);
    await page.waitForTimeout(1000);
    await helper.type(dashboard.BUSINESS_UNITS, 'FU01 US BU01');
    await page.waitForTimeout(200);
    await helper.selectAutocompleteOption(dashboard.SUPPLIER, 'Allied Manufacturing');
    await page.waitForTimeout(200);
    // Uncomment the below lines when ready to proceed with full invoice details
    // await page.locator(dashboard.AMOUNT[0]).waitFor({ state: 'visible', timeout: 10000 });
    await helper.type(dashboard.AMOUNT, '900');
    // // await helper.type(dashboard.AMOUNT, '900').waitFor({ state: 'visible', timeout: 10000 });
    await helper.type(dashboard.DATE, '03/10/2025');
    await helper.click(dashboard.SHOW_MORE);
    await helper.click(dashboard.ACCOUNTING);
    await helper.type(dashboard.ACCOUNTING_DATE, '03/10/2025');
    await helper.click(dashboard.GENRAL);
    await helper.type(dashboard.INVOICE_NUMBER, 'AGINV004');
    await helper.click(dashboard.MATCH_INVOICE);
    await helper.click(dashboard.PURCHASE_INVOICE);
    await helper.click(dashboard.PO_INVOICE);
    await helper.click(dashboard.APPLY_PO);
    await helper.type(dashboard.PO_AMOUNT, '900');
    await helper.click(dashboard.SAVE_CLOSE);

  } catch (error) {
    console.error(`Test failed:`, error);
    throw error; // Re-throw to mark test as failed
  }
});
