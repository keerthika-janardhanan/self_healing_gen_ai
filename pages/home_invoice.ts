import { Page } from '@playwright/test';
import { SelfHealingHelper } from '../utils/selfHealingHelper';

export class DashboardPage {
  readonly page: Page;
  readonly helper: SelfHealingHelper;

  USER = ['xpath=//*[@id="idcs-signin-basic-signin-form-username"]'];
  PASSWORD = ['xpath=//*[@id="idcs-signin-basic-signin-form-password|input"]'];
  LOGIN = ['xpath=//*[@id="idcs-signin-basic-signin-form-submit"]/button/div'];

  MENU = ['xpath=//*[@id="pt13243_UISmmLink"]'];
  PAYABLES = ['xpath=//*[@id="pt1:_UISnvr:0:nvgpgl1_groupNode_payables"]'];
  INVOICE = ['xpath=//*[@id="pt1:_UISnvr:0:nv_itemNode_payables_payables_invoices"]'];

  CREATE_INVOICE = ['xpath=//*[@id="_FOpt2:_FOr1:0:_FONSr2:0:_FOTsr1:11:pm1:r1:0:r1:0:ITPdtl:0:AT1:_ATp:ct2"]'];
  // CREATE_INVOICE = '//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:_FOTsr1:0:pm1:r1:0:r1:0:ITPdtl:0:AT1:_ATp:ATtb2::oc"]/table/tbody/tr/td[1]/a';
  BUSINESS_UNITS = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr4:0:MAnt4:1:pm2:r1:0:ap1:r2:0:ic2::content"]'];
  SUPPLIER = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:1:pm1:r1:0:ap1:r2:0:ic3::content"]'];
  AMOUNT = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:1:pm1:r1:0:ap1:r2:0:i3::content"]'];
  DATE = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:0:pm1:r1:0:ap1:r2:0:id2::content"]'];
  SHOW_MORE = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:0:pm1:r1:0:ap1:cl1"]'];
  ACCOUNTING = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:0:pm1:r1:0:ap1:sm2::disAcr"]'];
  ACCOUNTING_DATE = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:0:pm1:r1:0:ap1:id4::content"]'];
  GENRAL = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:0:pm1:r1:0:ap1:sm1::disAcr"]']
  INVOICE_NUMBER = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:0:pm1:r1:0:ap1:r3:0:i2::content"]'];
  MATCH_INVOICE = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:1:pm1:r1:0:ap1:cg1"]'];
  PURCHASE_INVOICE = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:0:pm1:r1:0:ap1:r11:1:q1:value10::lovIconId"]'];
  PO_INVOICE = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:0:pm1:r1:0:ap1:r11:1:q1:value10::dropdownPopup::dropDownContent::db"]/table/tbody/tr[2]/td[1]'];
  APPLY_PO = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:0:pm1:r1:0:ap1:cb17"]'];
  PO_AMOUNT = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:0:pm1:r1:0:ap1:at2:_ATp:ta2:0:i26::content"]'];
  SAVE_CLOSE = ['xpath=//*[@id="_FOpt1:_FOr1:0:_FONSr2:0:MAnt2:0:pm1:r1:0:ap1:ct5"]/a'];

  constructor(page: Page) {
    this.page = page;
    this.helper = new SelfHealingHelper(page);
  }
}
