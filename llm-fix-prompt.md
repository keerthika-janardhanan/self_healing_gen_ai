# LLM Prompt — Fix Existing Playwright Project + Update Python Code Generator

You are an expert in Playwright, TypeScript, and Python. You will be given:
1. An existing Playwright TypeScript test automation project with code quality issues
2. An existing Python script that auto-generates locator, page, and spec files from a UI recording session

Your job is to:
- Fix all issues in the existing TypeScript project files
- Rewrite the Python generator so every file it produces matches the standards defined below

Read every section carefully before making any changes.

---

## PART A — PROJECT CONTEXT

This is a Playwright + TypeScript test automation project for Oracle Fusion Cloud and Workday applications.

### A1. How tests are created — the full recording flow

Understanding this flow is essential before making any changes. Every generated locator, page, and spec file originates from this pipeline:

```
Step 1 — RECORD
  User performs actions in Chromium browser.
  Playwright captures every interaction as a raw step:
  { action: 'fill', selector: '...', value: '...', pageTitle: '...' }

Step 2 — STEP REVIEW (user-driven)
  User reviews each captured step and makes two decisions:

  Decision A — Locator type selection
    For each element the user chooses one of:
    - xpath            → "xpath=//input[@id='...']"
    - css              → "input[name='username']"
    - getByRole        → "role=textbox[name='Username']"
    - getByLabel       → "label=Username"
    - getByPlaceholder → "placeholder=Enter username"
    - getByTestId      → "[data-testid='username-input']"
    The selected locator is what goes into the locator file for that element.

  Decision B — Mark as validation step (optional)
    User can mark any step as a VALIDATION step.
    A validation step does not perform an action — it asserts that something
    is true on the page after a previous action has completed.
    Validation steps are separate from action steps in both the page object
    and the spec file.

Step 3 — VALIDATION TYPE SELECTION (only for steps marked as validation)
  For each validation step the user chooses one of two types:

  TYPE 1 — Text visible check (getByText)
    Checks whether a specific string is visible anywhere on the page.
    The user selects "getByText" as the locator strategy.
    The expected text value is taken from the test data sheet column
    specified in testmanager.xlsx (IDName / ReferenceID pattern).
    Generated assertion:
      await expect(page.getByText(String(testData['<DataColumn>']))).toBeVisible();

  TYPE 2 — Locator + expected value from test data
    User selects a specific locator (xpath, getByRole, etc.) that points
    to the exact element whose value or text needs to be verified.
    The expected value is taken from the test data sheet column.
    Generated assertion (choose based on element type):
      await expect(page.locator(<locator>)).toHaveText(String(testData['<DataColumn>']));
      await expect(page.locator(<locator>)).toHaveValue(String(testData['<DataColumn>']));
      await expect(page.locator(<locator>)).toBeVisible();

Step 4 — SAVE REVIEWED FLOW AS JSON
  After the user completes step review and validation marking, the finalised
  flow is saved as a JSON file at:

    app/generated_flow/<TestCaseID>.json

  Example path:  app/generated_flow/TC_INV_001.json

  One JSON file per test case.
  The Python generator reads from this folder — it does NOT receive live input.
  The JSON schema is defined in full in section D1.

Step 5 — FILE GENERATION
  Python generator reads app/generated_flow/<TestCaseID>.json and produces:
  - locators/<PageName>Page.ts           (action locators + validation locators)
  - pages/<PageName>Page.ts              (action methods + validation methods)
  - tests/TC_<MODULE>_<ID>_<Desc>.spec.ts  (action steps + validation steps)
```

This flow means every generated file has two kinds of content: **action** content (interacting with the page) and **validation** content (asserting the page state). Both must be represented clearly and separately.

### Folder structure (must be maintained exactly as shown)
```
project-root/
├── locators/                  ← selector strings only, one file per page
├── pages/                     ← page object classes, one file per page
├── tests/                     ← spec files + testSetup.ts
│   └── testSetup.ts
├── util/
│   ├── csvFileManipulation.ts
│   ├── screenshot.ts
│   └── methods.utility.ts
├── data/                      ← Excel test data files
├── testmanager.xlsx            ← controls which tests run and which data row to use
├── playwright.config.ts
├── package.json
└── tsconfig.json
```

---

## PART B — STANDARDS (apply to both existing fixes and generator output)

### B1. File naming

| File type | Convention | Example |
|---|---|---|
| Locator | `PascalCasePage.ts` | `CloudSignInPage.ts` |
| Page | `PascalCasePage.ts` | `CloudSignInPage.ts` |
| Spec | `TC_<MODULE>_<ID>_<Description>.spec.ts` | `TC_INV_001_CreateInvoice.spec.ts` |

Rules:
- All three files for the same page share the same PascalCase base name
- No spaces, hyphens, or dots in the middle of file names
- No lowercase file names (e.g. `cloudsignin.ts` is wrong)
- No double extensions (e.g. `CloudSignInPage.pages.ts` is wrong)
- No auto-generated overly long names from full page titles
- Spec files: `TC_` prefix, module code, numeric ID, short description, `.spec.ts` suffix

### B2. Locator file standard

Every locator file must follow this exact pattern — no exceptions:

```typescript
/**
 * Locators for the <PageName> page.
 */
const <PageName>Locators = {
  // camelCase keys — describe PURPOSE of the element, not its DOM path or raw text
  usernameInput:   "xpath=//input[@id=//label[normalize-space(.)='Username']/@for]",
  nextButton:      "xpath=//button[normalize-space(.)='Next']",
  navigatorLink:   "xpath=//a[normalize-space(.)='Navigator']",
  submitButton:    "role=button[name='Submit']",
} as const;

export default <PageName>Locators;
```

Rules:
- No imports
- No class, no function, no logic — only a plain object of strings
- `as const` always present
- Export style: always `const X = {...} as const; export default X;`
- Key names must be meaningful: `usernameInput` not `step1Element`, not `xpathDiv3`, not `wereHavingIssuesLoadingThePersonalizedContent...`
- If a key has to be named `searchButton` and there are two search buttons, use descriptive suffixes: `nameSearchButton`, `processSearchButton` — never `searchButton2`
- Prefer ARIA/role selectors and label-for XPath. Use internal generated IDs (like Oracle ADF `_FOpt1:...`) only when no semantic alternative exists, and add a comment: `// TODO: replace when Oracle adds data-testid`
- No duplicate keys within the same file

### B3. Page file standard

Every page file must follow this exact pattern:

```typescript
import { Page, Locator, expect } from '@playwright/test';
import locators from '../locators/<PageName>';

class <PageName> {
  private readonly page:         Page;
  private readonly someLocator:  Locator;
  private readonly otherLocator: Locator;

  constructor(page: Page) {
    this.page         = page;
    this.someLocator  = page.locator(locators.someLocator).first();
    this.otherLocator = page.locator(locators.otherLocator).first();
  }

  /** Navigate to the page and wait for it to be ready. */
  async goto(): Promise<void> {
    await this.page.goto('/');
    await this.someLocator.waitFor({ state: 'visible' });
  }

  /** Describe what this action does. Parameters are the values needed. */
  async performAction(value: string): Promise<void> {
    await this.someLocator.waitFor({ state: 'visible' });
    await this.someLocator.fill(value);
    await this.otherLocator.click();

    // Post-action assertion — confirms the action succeeded before returning
    await expect(
      this.page.getByRole('heading', { name: 'Expected heading' })
    ).toBeVisible({ timeout: 20_000 });
  }
}

export default <PageName>;
```

Rules:
- Locators are `private readonly` — never public
- Constructors assign locators; all other logic goes into action methods
- Every action method is `async` and returns `Promise<void>`
- Every action method ends with an `expect()` assertion to confirm the outcome
- No hardcoded URLs (use `'/'` with `baseURL` from `playwright.config.ts`)
- No hardcoded credentials or test data — these are passed in as parameters
- No `page.screenshot()` calls anywhere in page files
- Action methods represent user-meaningful actions (`login()`, `navigateToInvoices()`, `selectBusinessUnit()`) — not individual field fills (`setUsernameInputField()`)
- Locator property names mirror the key names from the locator file exactly

### B4. testSetup.ts standard

```typescript
import { test as baseTest, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';
import { getTestToRun, shouldRun } from '../util/csvFileManipulation';

export interface TestFixtures {
  executionList: Record<string, any>[];
}

export const test = baseTest.extend<TestFixtures>({
  executionList: async ({}, use) => {
    const testManagerPath = path.join(__dirname, '../testmanager.xlsx');
    let list: Record<string, any>[] = [];
    if (fs.existsSync(testManagerPath)) {
      try { list = getTestToRun(testManagerPath); }
      catch (err: any) { console.warn('[testSetup] Could not load testmanager.xlsx:', err.message); }
    } else {
      console.log('[testSetup] testmanager.xlsx not found — all tests will run');
    }
    await use(list);
  },
});

export { expect, shouldRun };
```

Rules:
- `executionList` fixture loads `testmanager.xlsx` once per worker — never per spec
- Re-export `expect` and `shouldRun` so spec files only need one import
- No credentials fixture — credentials come from the test data file

### B5. Spec file standard

```typescript
import { test, shouldRun }  from './testSetup';
import <PageOne>            from '../pages/<PageOne>';
import <PageTwo>            from '../pages/<PageTwo>';
import { readExcelData }    from '../util/csvFileManipulation';
import { namedStep }        from '../util/screenshot';
import * as path            from 'path';

test.describe('TC_<MODULE>_<ID> — <Short Description>', () => {

  let testData: Record<string, any>;

  // beforeAll MUST be inside test.describe — never outside
  test.beforeAll(async ({ executionList }) => {
    const row = executionList.find(r => r['TestCaseID'] === 'TC_<MODULE>_<ID>') ?? {};

    testData = readExcelData(
      path.join(__dirname, '../data/', String(row['DatasheetName'] ?? '')),
      String(row['SheetTab']    ?? 'Sheet1'),
      String(row['ReferenceID'] ?? ''),
      String(row['IDName']      ?? '')
    );

    if (!testData || Object.keys(testData).length === 0) {
      throw new Error('TC_<MODULE>_<ID>: No data found. Check testmanager.xlsx.');
    }
  });

  const run = (name: string, fn: Parameters<typeof test>[1]) =>
    (shouldRun(name) ? test : test.skip)(name, fn);

  run('TC_<MODULE>_<ID>', async ({ page, testInfo }) => {

    const pageOne = new <PageOne>(page);
    const pageTwo = new <PageTwo>(page);

    // Credentials always come from the test data row
    const credentials = {
      username: String(testData['Username'] ?? ''),
      password: String(testData['Password'] ?? ''),
    };

    await namedStep('Step 1 — <Describe what this step does>', page, testInfo, async () => {
      await pageOne.goto();
    });

    await namedStep('Step 2 — <Describe what this step does>', page, testInfo, async () => {
      await pageOne.login(credentials);
    });

    await namedStep('Step 3 — <Describe what this step does>', page, testInfo, async () => {
      await pageTwo.someAction(String(testData['SomeColumn']));
    });

  });

});
```

Rules:
- Import `test` from `./testSetup` — never from `@playwright/test` directly
- `test.beforeAll()` always inside `test.describe()` — never outside
- `executionList` fixture used for data loading — no manual `getTestToRun()` call in spec
- Credentials read from `testData` row — never hardcoded, never from `.env`
- Every interaction goes through a page object method — no `page.fill()`, `page.click()`, `page.goto()` directly in the spec
- `namedStep()` wraps every step — **never call `page.screenshot()` or `attachScreenshot()` in the spec**
- Step labels must exactly describe what the step does (they appear in the HTML report)
- No `page.screenshot()` calls anywhere in the spec file

### B6. screenshot.ts standard

Replace the existing `util/screenshot.ts` entirely with this:

```typescript
import { Page, TestInfo, test } from '@playwright/test';

/**
 * Wraps a test action as a named Playwright step.
 * Waits for the page to settle after the action, then attaches ONE screenshot.
 * Use for: navigation, form fills, button clicks.
 */
export async function namedStep(
  label:    string,
  page:     Page,
  testInfo: TestInfo,
  action:   () => Promise<void>
): Promise<void> {
  await test.step(label, async () => {
    await action();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(300);
    const screenshot = await page.screenshot({ fullPage: true });
    await testInfo.attach(label, { body: screenshot, contentType: 'image/png' });
  });
}

/**
 * Variant for steps where a specific element must appear before the screenshot is meaningful.
 * Use for: search results, dropdowns, dialogs, async data loads.
 */
export async function namedStepAfterElement(
  label:       string,
  page:        Page,
  testInfo:    TestInfo,
  action:      () => Promise<void>,
  waitForText: string
): Promise<void> {
  await test.step(label, async () => {
    await action();
    await page.getByText(waitForText).first().waitFor({ state: 'visible' });
    const screenshot = await page.screenshot({ fullPage: true });
    await testInfo.attach(label, { body: screenshot, contentType: 'image/png' });
  });
}
```

### B7. testmanager.xlsx column structure

The `testmanager.xlsx` file must have these exact column names in the `ExecutionPlan` sheet:

| Column | Purpose |
|---|---|
| `TestCaseID` | Unique ID matching the test name in the spec (e.g. `TC_INV_001`) |
| `Execute` | `Yes` to run, `No` to skip |
| `DatasheetName` | Excel file name inside `data/` folder (e.g. `invoicedata.xlsx`) |
| `SheetTab` | Sheet tab name inside the Excel file (e.g. `Sheet1`) |
| `ReferenceID` | The row ID to fetch (e.g. `INV_001`) |
| `IDName` | Column name in the data file that holds the ReferenceID (e.g. `InvoiceID`) |

### B8. Data file structure

Each file in `data/` has a header row. The column whose name equals `IDName` is the lookup key. Credentials (`Username`, `Password`) sit in this file — not in `.env` and not hardcoded.

```
InvoiceID | Username  | Password  | BusinessUnit     | Supplier | InvoiceNumber | ...
INV_001   | FIN_IMPL  | P@ssw0rd  | UK Business Unit | Dell Inc | INV-2024-001  | ...
```

### B9. Playwright config requirements

```typescript
export default defineConfig({
  timeout: 180000,
  expect: { timeout: 40 * 1000 },
  testDir: './tests',
  outputDir: `test-results/${process.env.REFERENCE_ID || 'default'}`,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [
    ['html', { outputFolder: path.join('report', `run-${timestamp}`), open: 'never' }],
    ['json', { outputFile: path.join('report', `run-${timestamp}`, 'report.json') }],
  ],
  use: {
    baseURL: process.env.BASE_URL || 'https://your-default-url.com',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    navigationTimeout: 40 * 1000,
    actionTimeout: 40 * 1000,
    // headless must be true by default; only false when HEADLESS=false env var is set
    headless: process.env.HEADLESS !== 'false',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
```

### B10. Validation step standard

Validation steps are distinct from action steps. They must never be mixed into action methods — they live in their own methods and their own `namedStep` blocks.

#### Where validation locators go in the locator file

Validation locators follow the same rules as action locators. Group them under a comment so they are clearly separated:

```typescript
const CreateInvoicePageLocators = {
  // ── Action locators ──────────────────────────────────────────────────────
  businessUnitInput:   "xpath=//input[@id=//label[normalize-space(.)='Business Unit']/@for]",
  supplierInput:       "xpath=//input[@id=//label[normalize-space(.)='Supplier']/@for]",
  invoiceNumberInput:  "xpath=//input[@id=//label[normalize-space(.)='Number']/@for]",
  saveButton:          "xpath=//a[normalize-space(.)='Save']",

  // ── Validation locators ──────────────────────────────────────────────────
  // These are used only in verify* methods in the page object.
  invoiceStatusText:   "xpath=//span[@id='invoiceStatus']",
  invoiceNumberField:  "xpath=//input[@id=//label[normalize-space(.)='Number']/@for]",
} as const;

export default CreateInvoicePageLocators;
```

#### Where validation methods go in the page file

Every validation method must:
- Start with the prefix `verify` — e.g. `verifyInvoiceNumber()`, `verifyStatusText()`
- Accept the expected value as a parameter — never hardcode the expected value
- Use `expect()` to assert — never just read the value and return it
- Be `async` and return `Promise<void>`

```typescript
// ── Type 1 validation: text visible anywhere on the page ──────────────────
// User selected getByText strategy during step review.
// Checks that the string is visible somewhere on the page — no specific locator needed.
async verifyTextVisible(expectedText: string): Promise<void> {
  await expect(
    this.page.getByText(expectedText)
  ).toBeVisible({ timeout: 20_000 });
}

// ── Type 2 validation: element text matches expected value ─────────────────
// User selected a specific locator (xpath / role / etc.) during step review.
// Checks the exact content of a specific element.
async verifyInvoiceNumber(expectedValue: string): Promise<void> {
  await this.invoiceNumberField.waitFor({ state: 'visible' });
  await expect(this.invoiceNumberField).toHaveValue(expectedValue);
}

// ── Type 2 validation: element text (for non-input display fields) ─────────
async verifyStatusText(expectedText: string): Promise<void> {
  await this.invoiceStatusText.waitFor({ state: 'visible' });
  await expect(this.invoiceStatusText).toHaveText(expectedText);
}
```

#### How to choose between `toHaveValue`, `toHaveText`, and `toBeVisible`

| Element type | Correct assertion |
|---|---|
| `<input>`, `<textarea>`, `<select>` | `toHaveValue(expected)` |
| Display text, `<span>`, `<div>`, `<td>` | `toHaveText(expected)` |
| Any element — just confirm it exists on screen | `toBeVisible()` |
| Type 1 validation (getByText anywhere on page) | `getByText(expected).toBeVisible()` |

#### How validation steps appear in the spec file

Validation steps are `namedStep` blocks just like action steps, but they call `verify*` methods.
The label must start with `Verify —` so it is instantly recognisable in the HTML report.

```typescript
// Action step — performs an interaction
await namedStep('Step 7 — Fill Invoice Number', page, testInfo, async () => {
  await createInvoicePage.fillInvoiceHeader(
    String(testData['InvoiceNumber']),
    String(testData['InvoiceAmount'])
  );
});

// Validation step — Type 1 (text visible check, getByText strategy)
// Verifies the confirmation message text appears anywhere on the page.
await namedStep('Verify — Invoice saved confirmation message is visible', page, testInfo, async () => {
  await createInvoicePage.verifyTextVisible(String(testData['ConfirmationMessage']));
});

// Validation step — Type 2 (specific locator, value from test data)
// Verifies the invoice number field holds the correct value after save.
await namedStep('Verify — Invoice number matches expected value', page, testInfo, async () => {
  await createInvoicePage.verifyInvoiceNumber(String(testData['InvoiceNumber']));
});
```

#### Validation column in the test data file

For every validation step that checks a value, add the expected value as a column in the test data Excel file.
The column name is the `DataColumn` referenced in the test data mapping.

```
InvoiceID | ... | InvoiceNumber | ConfirmationMessage          | InvoiceStatus
INV_001   | ... | INV-2024-001  | Invoice saved successfully   | Validated
```

#### Summary rules for validation steps

- Type 1 (getByText): `page.getByText(value).toBeVisible()` — no locator file entry needed, no `waitFor`
- Type 2 (specific locator): locator goes in locator file under `// Validation locators`, page has a `verify*` method, spec calls that method via `namedStep`
- Step label always starts with `Verify —`
- Expected value always comes from `testData['<ColumnName>']` — never hardcoded
- Validation steps never perform any action (no `.fill()`, `.click()`, `.goto()`) — they only assert
- Validation steps are never mixed inside an action method — they are always separate `verify*` methods

---

## PART C — EXISTING FILE ISSUES TO FIX

Fix every one of these issues in the existing project files. Do not rewrite files that don't need changes.

### C1. tests/ folder

**Issue: spaces in spec file names**
Rename these files:
- `AP Inv Non Approval Flow New.spec.ts` → `TC_INV_002_APInvNonApprovalFlow.spec.ts`
- `PPR - Payment Process Request.spec.ts` → `TC_PPR_001_PaymentProcessRequest.spec.ts`
- `User Creation.spec.ts` → `TC_USR_001_UserCreation.spec.ts`

**Issue: inconsistent naming**
Rename these files:
- `TC1001-login.spec.ts` → `TC_LOGIN_001_Login.spec.ts`
- `TC1001_test.spec.ts` → `TC_LOGIN_002_Login.spec.ts`
- `TC1002-login.spec.ts` → `TC_LOGIN_003_Login.spec.ts`
- `create-invoice-payables.spec.ts` → `TC_INV_003_CreateInvoicePayables.spec.ts`
- `fnol-newflow.spec.ts` → `TC_FNOL_001_FnolNewFlow.spec.ts`
- `bgestd.spec.ts` → `TC_BGE_001_BgestdFlow.spec.ts`
- `usr-create.spec.ts` → `TC_USR_002_UserCreate.spec.ts`
- `workday0044.spec.ts` → `TC_WD_001_Workday.spec.ts`
- `testlogin.spec.ts` → `TC_LOGIN_004_Login.spec.ts`

**Issue: debug/trial files committed to repo**
Delete these files entirely:
- `tests/_last_trial_script.ts`
- `test_data_loading.js` (root level)

**Issue: hardcoded credentials**
In any spec file where `page.fill()` is called with a hardcoded username or password string, replace with values read from `testData['Username']` and `testData['Password']`.

**Issue: `test.beforeAll()` outside `test.describe()`**
In `TC_LOGIN_001_Login.spec.ts` (was `TC1001-login.spec.ts`) and `TC_LOGIN_004_Login.spec.ts` (was `testlogin.spec.ts`), move the `test.beforeAll()` block inside the `test.describe()` block.

**Issue: duplicate screenshots in every spec**
In every spec file, remove all occurrences of:
```typescript
const screenshot = await page.screenshot();
attachScreenshot('...', testinfo, screenshot);
```
inside `namedStep` action blocks. `namedStep` handles screenshots automatically — these lines are redundant.

**Issue: import `attachScreenshot` no longer needed**
Remove `attachScreenshot` from all import statements in spec files:
```typescript
// Remove attachScreenshot from this import everywhere it appears:
import { attachScreenshot, namedStep } from '../util/screenshot.ts';
// Replace with:
import { namedStep } from '../util/screenshot';
```

**Issue: some specs import from old `.page.ts` files, others from `.pages.ts` files**
Standardise all spec imports to use the canonical PascalCase page file with no extra extension:
```typescript
// Wrong:
import CloudSignInPage from '../pages/cloudsignin.page.ts';
import WelcomePage from '../pages/WelcomePage.pages';
// Correct:
import CloudSignInPage from '../pages/CloudSignInPage';
import WelcomePage from '../pages/WelcomePage';
```

**Issue: raw `page.` calls inside spec test bodies**
In `TC_INV_002_APInvNonApprovalFlow.spec.ts` (was `AP Inv Non Approval Flow New.spec.ts`) and similar files, the test body calls `page.getByRole().fill()` and `page.locator().click()` directly. Move all such interactions into the appropriate page object method. The spec should only call `namedStep` and page object methods.

**Issue: misleading step labels**
Fix step labels where the text does not match what the code does. Every `namedStep` label must describe exactly what happens in that step.

### C2. pages/ folder

**Issue: two generations of page files co-existing**
The old generation (files ending in `.page.ts`) and new generation (files ending in `.pages.ts`) must be consolidated. Keep one file per page named `PascalCasePage.ts`.

Files to delete (old generation — they are superseded):
- `cloudsignin.page.ts`
- `welcome.page.ts`
- `invoiceworkbenchinvoicesoraclefusioncloudapplications.page.ts`

Files to delete (new auto-generated with wrong extension):
- `CloudSignInPage.pages.ts` → rename to `CloudSignInPage.ts`
- `WelcomePage.pages.ts` → rename to `WelcomePage.ts`
- All other `*.pages.ts` files → rename by removing the `.pages` part

After renaming, merge the useful action methods from the old `.page.ts` files into the new `.ts` files:
- `cloudsignin.page.ts` had `goto()`, `login()`, `enterPasswordAndSubmit()` — keep these in `CloudSignInPage.ts`
- `welcome.page.ts` had `navigateToInvoices()` — keep this in `WelcomePage.ts`

**Issue: empty `applyData()` method in `WelcomePage.pages.ts`**
Remove the `applyData()` method if it has no implementation. Keep only methods that do something.

**Issue: auto-generated unreadable property names**
Rename all properties that are auto-generated long strings. Examples:
- `bidashboard172a3599biexecbindingtfiframeFieldButton` → `dashboardIframe`
- `wereHavingIssuesLoadingThePersonalizedContentOnYourHomepageHoweverActionsFromTheMenButton` → `loadingContainer`

**Issue: `private` missing on locator properties**
All locator properties in page classes must be `private readonly`. Change any that are declared as `public` or without access modifier.

**Issue: `BgestdPage.ts` and `CreateinvoicepayablesPage.ts` — non-standard names**
Rename to `BgestdPage.ts` (acceptable) and `CreateInvoicePayablesPage.ts` (capitalise correctly).

### C3. locators/ folder

**Issue: duplicate locator files**
Delete the following files which are duplicates of the PascalCase versions:
- `cloudsignin.ts` (duplicate of `CloudSignInPage.ts`)
- `welcome.ts` (empty — delete)
- `invoiceworkbenchinvoicesoraclefusioncloudapplications.ts` (duplicate)
- `PaymentsOracleFusionCloudApplicationsPage.ts` (duplicate of `Payments-OracleFusionCloudApplicationsPage.ts`)
- `SubmitPaymentProcessRequestPaymentsOracleFusionCloudApplicationsPage.ts` (duplicate)

**Issue: hyphens in locator file names**
Rename files with hyphens in their names:
- `CreateInvoice-Invoices-OracleFusionCloudApplicationsPage.ts` → `CreateInvoicePage.ts`
- `InvoiceWorkbench-Invoices-OracleFusionCloudApplicationsPage.ts` → `InvoiceWorkbenchPage.ts`
- `ManagePaymentProcessRequests-Payments-OracleFusionCloudApplicationsPage.ts` → `ManagePaymentProcessRequestsPage.ts`
- `MonitorProcesses-ScheduledProcesses-OracleFusionCloudApplicationsPage.ts` → `MonitorProcessesPage.ts`
- `Payments-OracleFusionCloudApplicationsPage.ts` → `PaymentsPage.ts`
- `Roles-SecurityConsole-OracleFusionCloudApplicationsPage.ts` → `SecurityConsoleRolesPage.ts`
- `SubmitPaymentProcessRequest-Payments-OracleFusionCloudApplicationsPage.ts` → `SubmitPaymentProcessRequestPage.ts`
- `Users-SecurityConsole-OracleFusionCloudApplicationsPage.ts` → `SecurityConsoleUsersPage.ts`

**Issue: kebab-case locator files**
Rename:
- `create-invoice-payables.ts` → `CreateInvoicePayablesPage.ts`
- `fnol-newflow.ts` → `FnolNewFlowPage.ts`

**Issue: inconsistent export style**
All locator files must use: `const <Name>Locators = { ... } as const; export default <Name>Locators;`
Files using `const locators = ...` or a unique variable name (e.g. `cloudsigninx`) must be updated.

**Issue: duplicate keys in same file**
In `MonitorProcessesPage.ts` (was `MonitorProcesses-...Page.ts`), rename `searchButton` and `searchButton2` to `nameSearchButton` and `processSearchButton`.

**Issue: step-numbered locator keys**
In all locator files, rename any key like `step10Element`, `step37Element`, `step43Element` to a name that describes what the element actually is.

### C4. util/ folder

**Issue: `csvFileManipulation.ts` has duplicate filter functions**
Remove `retrievingTestDataForTests` and `retrievingTestDataForInvoice` — they are identical to each other and nearly identical to `retrievingTestDataForHire`. Replace all three with one generic function:
```typescript
export function filterByColumn(data: any[], columnName: string, value: string): any[] {
  return data.filter(row => row[columnName] === value);
}
```

**Issue: dead code in `csvFileManipulation.ts`**
Remove `storeTestData()` function and the module-level `testData` variable — they are never called or exported.

**Issue: `methods.utility.ts` — untyped constructor**
Change `constructor(page)` to `constructor(page: Page)`.

**Issue: `methods.utility.ts` — dead method**
Remove `csvToStringArray()` — the comment already says it is replaced. Delete it.

**Issue: `requestmapping.ts` — references non-existent files**
The variables `jsonFilePath` and `csvFilePath` point to files that don't exist (`../apirequest/invoicerequest.json`, `../data/data.csv`). Remove these variable declarations. Keep only `doMapping()` if it is used; otherwise delete the file.

### C5. tsconfig.json

Replace with:
```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "NodeNext",
    "moduleResolution": "nodenext",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "esModuleInterop": true,
    "noEmit": true,
    "isolatedModules": true,
    "strict": true
  }
}
```

### C6. playwright.config.ts

- Change `headless: false` to `headless: process.env.HEADLESS !== 'false'`
- Uncomment and enable `dotenv` config at the top
- Change `baseURL` to use an environment variable: `baseURL: process.env.BASE_URL || 'https://ecqg-test.fa.us2.oraclecloud.com'`

---

## PART D — PYTHON GENERATOR REQUIREMENTS

You will be given an existing Python script that generates locator, page, and spec files from a UI recording session. Rewrite it to produce output that matches every standard in Part B and the validation standards in B10.

### D1. What the generator receives as input

The generator reads JSON files stored in `app/generated_flow/`. Each file represents one test case and is named after its test case ID (e.g., `app/generated_flow/TC_INV_001.json`). These files are produced by the UI recording + step review pipeline described in Part A1.

#### Entry point — two modes

The generator must support both of these invocation styles:

```bash
# Process a single test case
python generator.py app/generated_flow/TC_INV_001.json

# Process every .json file in the folder
python generator.py --all
```

When `--all` is passed, the generator iterates over every `*.json` file found in `app/generated_flow/` and produces the three output files (locator, page, spec) for each one. Both modes must produce identical output — `--all` is simply a loop over single-file processing.

#### JSON structure

Each JSON file contains one top-level object with a `test_case` block and a `pages` array. The top-level object has a `pages` array and a `test_case` object.

#### Full input schema

```json
{
  "test_case": {
    "id": "TC_INV_001",
    "module": "INV",
    "description": "CreateInvoice"
  },
  "pages": [
    {
      "page_name": "Cloud Sign In",
      "steps": [
        {
          "step_index": 1,
          "action": "fill",
          "purpose": "username input",
          "locator_type": "xpath",
          "locator_value": "xpath=//input[@id=//label[normalize-space(.)='Username']/@for]",
          "is_validation": false,
          "data_column": "Username"
        },
        {
          "step_index": 2,
          "action": "fill",
          "purpose": "password input",
          "locator_type": "xpath",
          "locator_value": "xpath=//input[@id=//label[normalize-space(.)='Password']/@for]",
          "is_validation": false,
          "data_column": "Password"
        },
        {
          "step_index": 3,
          "action": "click",
          "purpose": "next button",
          "locator_type": "xpath",
          "locator_value": "xpath=//button[normalize-space(.)='Next']",
          "is_validation": false,
          "data_column": null
        }
      ]
    },
    {
      "page_name": "Create Invoice",
      "steps": [
        {
          "step_index": 7,
          "action": "fill",
          "purpose": "invoice number input",
          "locator_type": "xpath",
          "locator_value": "xpath=//input[@id=//label[normalize-space(.)='Number']/@for]",
          "is_validation": false,
          "data_column": "InvoiceNumber"
        },
        {
          "step_index": 8,
          "action": "validate",
          "purpose": "invoice number confirmation",
          "locator_type": "getByText",
          "locator_value": null,
          "is_validation": true,
          "validation_type": "text_visible",
          "data_column": "InvoiceNumber"
        },
        {
          "step_index": 9,
          "action": "validate",
          "purpose": "invoice status field",
          "locator_type": "xpath",
          "locator_value": "xpath=//span[@id='invoiceStatus']",
          "is_validation": true,
          "validation_type": "locator_value",
          "data_column": "InvoiceStatus",
          "element_type": "span"
        }
      ]
    }
  ]
}
```

#### Field definitions

| Field | Type | Description |
|---|---|---|
| `step_index` | int | Global sequential step number across all pages |
| `action` | string | `"fill"`, `"click"`, `"select"`, `"navigate"`, `"validate"` |
| `purpose` | string | Human-readable description — used to derive the locator key name |
| `locator_type` | string | One of: `xpath`, `css`, `getByRole`, `getByLabel`, `getByPlaceholder`, `getByTestId`, `getByText` |
| `locator_value` | string or null | The full selector string. `null` for Type 1 validations (getByText) because no element locator is needed |
| `is_validation` | bool | `true` = this step is a validation step, not an action step |
| `validation_type` | string | Only present when `is_validation` is `true`. Either `"text_visible"` or `"locator_value"` |
| `data_column` | string or null | The column name in the test data Excel file that provides the value for this step |
| `element_type` | string | Only present for Type 2 validations. One of: `input`, `textarea`, `select`, `span`, `div`, `td`, `a`. Determines which Playwright assertion to use |

### D2. Locator file generation

For each page, generate one file at `locators/<PascalCasedPageName>Page.ts`.

```
PascalCase conversion rules:
  "Cloud Sign In"        → CloudSignInPage.ts
  "Invoice Workbench"    → InvoiceWorkbenchPage.ts
  "Create Invoice"       → CreateInvoicePage.ts
```

Key name conversion rules (applied to `purpose`):
```
"username input"            → usernameInput
"next button"               → nextButton
"search: business unit"     → businessUnitSearch
"submit payment process"    → submitPaymentProcessButton
"invoice number input"      → invoiceNumberInput
"invoice status field"      → invoiceStatusField
"invoice number confirm"    → invoiceNumberConfirm
```

Rules:
- Strip patterns like `"search:"`, `"click the element"`, `"step N"` entirely — derive a meaningful name from context
- Remove all non-alphanumeric characters, then camelCase the result
- Never produce keys longer than 40 characters
- Never produce keys like `step10Element`, `clickTheElementElement`, or auto-generated hashes
- If two elements on the same page have the same derived key, append a short descriptor: `nameSearchButton`, `processSearchButton` — never `searchButton2`
- Prefer ARIA / role selectors and label-for XPath. Use internal generated IDs only when no semantic alternative exists, and add a comment: `// TODO: replace when Oracle adds data-testid`
- No duplicate keys within the same file

**Mapping `locator_type` to selector format:**

| `locator_type` | Written in locator file as |
|---|---|
| `xpath` | `"xpath=//..."` |
| `css` | `"input[name='username']"` |
| `getByRole` | `"role=textbox[name='Username']"` |
| `getByLabel` | `"label=Username"` |
| `getByPlaceholder` | `"placeholder=Enter username"` |
| `getByTestId` | `"[data-testid='login-button']"` |
| `getByText` | **Not written to locator file** — used inline in the page method |

**Separation of action vs validation locators:**
- Steps where `is_validation: false` → entries go under `// ── Action locators` comment
- Steps where `is_validation: true` and `validation_type: "locator_value"` → entries go under `// ── Validation locators` comment
- Steps where `is_validation: true` and `validation_type: "text_visible"` (getByText) → **no locator entry**, add an inline comment only

Output template:
```typescript
/**
 * Locators for the <PageName> page.
 */
const <PageName>Locators = {
  // ── Action locators ──────────────────────────────────────────────────────
  usernameInput:      "xpath=//input[@id=//label[normalize-space(.)='Username']/@for]",
  passwordInput:      "xpath=//input[@id=//label[normalize-space(.)='Password']/@for]",
  nextButton:         "xpath=//button[normalize-space(.)='Next']",

  // ── Validation locators ──────────────────────────────────────────────────
  // invoiceNumberConfirm — Type 1 text_visible, no locator entry needed (uses getByText inline)
  invoiceStatusField: "xpath=//span[@id='invoiceStatus']",
} as const;

export default <PageName>Locators;
```

If there are no Type 2 validation steps, omit the validation section entirely.

### D3. Page file generation

For each page, generate one file at `pages/<PascalCasedPageName>Page.ts`.

The generated page must:
- Import locators from `'../locators/<PageName>'`
- Declare all locators as `private readonly Locator`
- Assign all locators in the constructor using `.first()`
- Generate one action method per logical group of interactions (not one method per field)
- Name action methods after what the user does: `login()`, `selectBusinessUnit()` — not `fillUsernameInput()`, `clickNextButton()`
- End every action method with an `expect()` assertion confirming the outcome
- Add a `goto()` method if this is a login or landing page
- Generate separate `verify*` methods for validation steps — never mix them into action methods

**Grouping rule for action methods:**
Elements that are part of the same user action belong in the same method.
`usernameInput`, `passwordInput`, `nextButton` → single `login(credentials)` method.

**Rules for `verify*` methods:**
- Method name starts with `verify`: `verifyInvoiceNumber()`, `verifyStatusText()`, `verifyTextVisible()`
- Accepts the expected value as a string parameter — never hardcoded
- Uses the correct assertion based on `element_type`:
  - `input`, `textarea`, `select` → `toHaveValue(expected)`
  - `span`, `div`, `td`, `a`, `p` → `toHaveText(expected)`
  - Type 1 (getByText) → `page.getByText(expected).toBeVisible()` — no locator property used

Output template:
```typescript
import { Page, Locator, expect } from '@playwright/test';
import locators from '../locators/<PageName>';

class <PageName> {
  private readonly page:           Page;
  // ── Action locators ────────────────────────────────────────────────────
  private readonly usernameInput:  Locator;
  private readonly passwordInput:  Locator;
  private readonly nextButton:     Locator;
  // ── Validation locators ────────────────────────────────────────────────
  private readonly invoiceStatusField: Locator;

  constructor(page: Page) {
    this.page               = page;
    this.usernameInput      = page.locator(locators.usernameInput).first();
    this.passwordInput      = page.locator(locators.passwordInput).first();
    this.nextButton         = page.locator(locators.nextButton).first();
    this.invoiceStatusField = page.locator(locators.invoiceStatusField).first();
  }

  // ── Action methods ──────────────────────────────────────────────────────

  async goto(): Promise<void> {
    await this.page.goto('/');
    await this.usernameInput.waitFor({ state: 'visible' });
  }

  async login(credentials: { username: string; password: string }): Promise<void> {
    await this.usernameInput.fill(credentials.username);
    await this.passwordInput.fill(credentials.password);
    await this.nextButton.click();
    await expect(
      this.page.getByRole('link', { name: 'Navigator' })
    ).toBeVisible({ timeout: 30_000 });
  }

  // ── Validation methods ──────────────────────────────────────────────────

  // Type 1 — text visible anywhere on the page (getByText strategy)
  async verifyTextVisible(expectedText: string): Promise<void> {
    await expect(
      this.page.getByText(expectedText)
    ).toBeVisible({ timeout: 20_000 });
  }

  // Type 2 — specific locator, non-input display element (toHaveText)
  async verifyStatusText(expectedText: string): Promise<void> {
    await this.invoiceStatusField.waitFor({ state: 'visible' });
    await expect(this.invoiceStatusField).toHaveText(expectedText);
  }

  // Type 2 — specific locator, input element (toHaveValue)
  async verifyInvoiceNumber(expectedValue: string): Promise<void> {
    await this.invoiceNumberField.waitFor({ state: 'visible' });
    await expect(this.invoiceNumberField).toHaveValue(expectedValue);
  }
}

export default <PageName>;
```

### D4. Spec file generation

For each test flow, generate one file at `tests/TC_<MODULE>_<ID>_<Description>.spec.ts`.

The generator derives all steps from the input JSON — both action steps and validation steps — and places them in `step_index` order.

**Action step template:**
```typescript
await namedStep('Step <N> — <describe the action>', page, testInfo, async () => {
  await <pageInstance>.<actionMethod>(<arguments from testData>);
});
```

**Validation step — Type 1 (text_visible / getByText):**
Label starts with `Verify —`. Calls `verifyTextVisible()` with the value from `testData`.
```typescript
await namedStep('Verify — <purpose> is visible on page', page, testInfo, async () => {
  await <pageInstance>.verifyTextVisible(String(testData['<data_column>'] ?? ''));
});
```

**Validation step — Type 2 (locator_value):**
Label starts with `Verify —`. Calls the specific `verify*` method for that element.
```typescript
await namedStep('Verify — <purpose> matches expected value', page, testInfo, async () => {
  await <pageInstance>.verify<PurposePascalCase>(String(testData['<data_column>'] ?? ''));
});
```

Full spec output template:
```typescript
import { test, shouldRun }  from './testSetup';
import { readExcelData }    from '../util/csvFileManipulation';
import { namedStep }        from '../util/screenshot';
// one import per page used — PascalCase, no extension
import CloudSignInPage      from '../pages/CloudSignInPage';
import CreateInvoicePage    from '../pages/CreateInvoicePage';
import * as path            from 'path';

test.describe('TC_INV_001 — CreateInvoice', () => {

  let testData: Record<string, any>;

  test.beforeAll(async ({ executionList }) => {
    const row = executionList.find(r => r['TestCaseID'] === 'TC_INV_001') ?? {};
    testData = readExcelData(
      path.join(__dirname, '../data/', String(row['DatasheetName'] ?? '')),
      String(row['SheetTab']    ?? 'Sheet1'),
      String(row['ReferenceID'] ?? ''),
      String(row['IDName']      ?? '')
    );
    if (!testData || Object.keys(testData).length === 0) {
      throw new Error('TC_INV_001: No test data found. Check testmanager.xlsx.');
    }
  });

  const run = (name: string, fn: Parameters<typeof test>[1]) =>
    (shouldRun(name) ? test : test.skip)(name, fn);

  run('TC_INV_001', async ({ page, testInfo }) => {

    const cloudSignInPage   = new CloudSignInPage(page);
    const createInvoicePage = new CreateInvoicePage(page);

    const credentials = {
      username: String(testData['Username'] ?? ''),
      password: String(testData['Password'] ?? ''),
    };

    // ── Action steps ──────────────────────────────────────────────────────

    await namedStep('Step 1 — Navigate to application', page, testInfo, async () => {
      await cloudSignInPage.goto();
    });

    await namedStep('Step 2 — Login with credentials from test data', page, testInfo, async () => {
      await cloudSignInPage.login(credentials);
    });

    await namedStep('Step 7 — Fill invoice number', page, testInfo, async () => {
      await createInvoicePage.fillInvoiceHeader(
        String(testData['InvoiceNumber'] ?? ''),
        String(testData['InvoiceAmount'] ?? '')
      );
    });

    // ── Validation steps ──────────────────────────────────────────────────

    // Type 1 — text visible check (getByText strategy selected during step review)
    await namedStep('Verify — Invoice number confirmation text is visible', page, testInfo, async () => {
      await createInvoicePage.verifyTextVisible(String(testData['InvoiceNumber'] ?? ''));
    });

    // Type 2 — specific locator + expected value from test data
    await namedStep('Verify — Invoice status matches expected value', page, testInfo, async () => {
      await createInvoicePage.verifyStatusText(String(testData['InvoiceStatus'] ?? ''));
    });

  });

});
```

Rules:
- Step numbers follow `step_index` from the input JSON — sequential, never reordered
- Action step labels: sentence case, `Step N —` prefix
- Validation step labels: sentence case, `Verify —` prefix — never `Step N —`
- All values from test data: `String(testData['<column>'] ?? '')`
- Credentials always passed as the `credentials` object, not individual `testData` keys
- No `page.screenshot()`, no `attachScreenshot()`, no `page.fill()`, no `page.click()` directly in the spec

### D5. Python generator output validation

After generating each file, the generator must validate:
1. No file name contains spaces or hyphens
2. No spec file has `test.beforeAll` outside `test.describe`
3. No locator key is longer than 40 characters
4. No locator key matches `step\d+`, `clickTheElement`, or any string over 50 characters
5. No spec file contains `page.screenshot(`
6. No spec file contains `attachScreenshot(`
7. No spec file contains `.fill('` or `.fill("` with a literal string value (hardcoded fill check)
8. Every validation step label in a spec starts with `Verify —`
9. Every action step label in a spec starts with `Step `
10. No `verify*` method call appears inside an action `namedStep` block and vice versa

If any validation fails, print a clear error message:
```
VALIDATION ERROR in pages/CloudSignInPage.ts:
  Rule 4 violated — locator key too long: "wereHavingIssuesLoadingThePage..."
  File not written. Fix the purpose field in the input JSON and regenerate.
```

### D6. Python generator — file organisation

The generator must produce files into the correct subfolders:
```python
OUTPUT_DIRS = {
  'locators': 'locators/',
  'pages':    'pages/',
  'specs':    'tests/',
}
```

It must never overwrite an existing file without prompting the user first:
```
File already exists: pages/CloudSignInPage.ts
Overwrite? (y/n):
```

---

## PART E — THINGS TO LEAVE UNCHANGED

Do not modify:
- `util/csvFileManipulation.ts` functions `readExcelData`, `readExcelDataLines`, `readXlsmDataDynamic`, `getTestToRun`, `getTestToRunNew`, `shouldRun` — these are correct and working
- `util/referenceIdIncrementer.ts` — leave as-is
- `data/` folder contents — do not rename or modify any Excel files
- `testmanager.xlsx` — do not modify
- `package.json` dependencies — do not add or remove packages
- `executor.ts` — leave as-is

---

## PART F — OUTPUT EXPECTATIONS

When you respond:

1. List every file you are changing, creating, renaming, or deleting — with a one-line reason
2. Show the full content of every changed file
3. For renamed files, show the old name → new name
4. For the Python generator, show the complete rewritten script
5. Do not show unchanged files
6. After all changes, show a brief summary of what was done grouped by folder

---

*End of prompt.*

  // Type 2 — specific locator, input element (toHaveValue)
  async verifyInvoiceNumber(expectedValue: string): Promise<void> {
    await this.invoiceNumberField.waitFor({ state: 'visible' });
    await expect(this.invoiceNumberField).toHaveValue(expectedValue);
  }
}

export default <PageName>;
```

### D4. Spec file generation

For each test flow, generate one file at `tests/TC_<MODULE>_<ID>_<Description>.spec.ts`.

The generator places all steps in `step_index` order from the input JSON. Action steps and validation steps are interleaved in the order they occurred during recording — do not reorder them.

**Action step template:**
```typescript
await namedStep('Step <N> — <describe the action>', page, testInfo, async () => {
  await <pageInstance>.<actionMethod>(<arguments>);
});
```

**Validation step — Type 1 (`text_visible`, `getByText`):**
```typescript
await namedStep('Verify — <purpose> is visible on page', page, testInfo, async () => {
  await <pageInstance>.verifyTextVisible(String(testData['<data_column>'] ?? ''));
});
```

**Validation step — Type 2 (`locator_value`, specific locator):**
```typescript
await namedStep('Verify — <purpose> matches expected value', page, testInfo, async () => {
  await <pageInstance>.verify<PurposePascalCase>(String(testData['<data_column>'] ?? ''));
});
```

Full spec output template:
```typescript
import { test, shouldRun }  from './testSetup';
import { readExcelData }    from '../util/csvFileManipulation';
import { namedStep }        from '../util/screenshot';
import CloudSignInPage      from '../pages/CloudSignInPage';
import CreateInvoicePage    from '../pages/CreateInvoicePage';
import * as path            from 'path';

test.describe('TC_INV_001 — CreateInvoice', () => {

  let testData: Record<string, any>;

  test.beforeAll(async ({ executionList }) => {
    const row = executionList.find(r => r['TestCaseID'] === 'TC_INV_001') ?? {};
    testData = readExcelData(
      path.join(__dirname, '../data/', String(row['DatasheetName'] ?? '')),
      String(row['SheetTab']    ?? 'Sheet1'),
      String(row['ReferenceID'] ?? ''),
      String(row['IDName']      ?? '')
    );
    if (!testData || Object.keys(testData).length === 0) {
      throw new Error('TC_INV_001: No test data found. Check testmanager.xlsx.');
    }
  });

  const run = (name: string, fn: Parameters<typeof test>[1]) =>
    (shouldRun(name) ? test : test.skip)(name, fn);

  run('TC_INV_001', async ({ page, testInfo }) => {

    const cloudSignInPage   = new CloudSignInPage(page);
    const createInvoicePage = new CreateInvoicePage(page);

    const credentials = {
      username: String(testData['Username'] ?? ''),
      password: String(testData['Password'] ?? ''),
    };

    // ── Action steps ──────────────────────────────────────────────────────

    await namedStep('Step 1 — Navigate to application', page, testInfo, async () => {
      await cloudSignInPage.goto();
    });

    await namedStep('Step 2 — Login with credentials from test data', page, testInfo, async () => {
      await cloudSignInPage.login(credentials);
    });

    await namedStep('Step 7 — Fill invoice number and amount', page, testInfo, async () => {
      await createInvoicePage.fillInvoiceHeader(
        String(testData['InvoiceNumber'] ?? ''),
        String(testData['InvoiceAmount'] ?? '')
      );
    });

    // ── Validation steps ──────────────────────────────────────────────────

    // Type 1 — getByText: checks the string is visible anywhere on the page
    await namedStep('Verify — Invoice number confirmation text is visible', page, testInfo, async () => {
      await createInvoicePage.verifyTextVisible(String(testData['InvoiceNumber'] ?? ''));
    });

    // Type 2 — specific locator: checks element content matches test data value
    await namedStep('Verify — Invoice status matches expected value', page, testInfo, async () => {
      await createInvoicePage.verifyStatusText(String(testData['InvoiceStatus'] ?? ''));
    });

  });

});
```

Rules:
- Step order follows `step_index` from the input JSON — never reordered
- Action step labels: `Step N —` prefix, sentence case
- Validation step labels: `Verify —` prefix, sentence case — never `Step N —`
- All test data values: `String(testData['<column>'] ?? '')`
- Credentials always passed as the `credentials` object — never as individual `testData['Username']` inline
- No `page.screenshot()`, `attachScreenshot()`, `page.fill()`, `page.click()`, or `page.goto()` directly in the spec body

### D5. Python generator output validation

After generating each file, run these checks before writing it to disk. If any check fails, print the error and skip writing that file.

```
1.  File name contains spaces or hyphens          → reject
2.  test.beforeAll() is outside test.describe()   → reject
3.  Any locator key is longer than 40 characters  → reject
4.  Any locator key matches /^step\d+/            → reject
5.  Any locator key matches /clickTheElement/i    → reject
6.  Spec contains page.screenshot(               → reject
7.  Spec contains attachScreenshot(              → reject
8.  Spec contains .fill(' or .fill(" with a literal string value → reject
9.  A validation namedStep label does not start with 'Verify —'  → reject
10. An action namedStep label does not start with 'Step '        → reject
11. A verify* method call appears inside a Step namedStep block  → reject
12. A page action method call appears inside a Verify namedStep block → reject
```

Error format:
```
VALIDATION ERROR — tests/TC_INV_001_CreateInvoice.spec.ts
  Rule 6 violated: spec contains page.screenshot()
  File not written. Remove the offending line from the template and regenerate.
```

### D6. Python generator — file organisation

```python
OUTPUT_DIRS = {
    'locators': 'locators/',
    'pages':    'pages/',
    'specs':    'tests/',
}
```

Never overwrite an existing file silently. Always prompt:
```
File already exists: pages/CloudSignInPage.ts
Overwrite? (y/n):
```

---

## PART E — THINGS TO LEAVE UNCHANGED

Do not modify any of the following:
- `util/csvFileManipulation.ts` — functions `readExcelData`, `readExcelDataLines`, `readXlsmDataDynamic`, `getTestToRun`, `getTestToRunNew`, `shouldRun` are correct and working
- `util/referenceIdIncrementer.ts` — leave as-is
- `data/` folder contents — do not rename or modify any Excel files
- `testmanager.xlsx` — do not modify
- `package.json` dependencies — do not add or remove packages
- `executor.ts` — leave as-is

---

## PART F — OUTPUT EXPECTATIONS

When you respond:

1. List every file you are **changing**, **creating**, **renaming**, or **deleting** — one line each with a reason
2. Show the **full content** of every new or changed file
3. For renamed files: show `old name → new name`
4. For the Python generator: show the **complete rewritten script**
5. Do **not** show unchanged files
6. End with a brief summary table grouped by folder showing what was done

---

*End of prompt.*
