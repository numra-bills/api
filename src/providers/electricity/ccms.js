import axios from "axios";
import { HttpsProxyAgent } from "https-proxy-agent";
import { notFound, upstream } from "../../http/errors.js";
import { parseAmount } from "../../domain/snapshot.js";

const BILL_URL = "https://ccms.pitc.com.pk/api/details/bill";

function httpConfig() {
  const config = {
    timeout: 30000,
    validateStatus: () => true,
    headers: { Accept: "application/json" },
  };
  if (process.env.PROXY_URL) {
    config.httpsAgent = new HttpsProxyAgent(process.env.PROXY_URL);
    config.proxy = false;
  }
  return config;
}

function text(value) {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed || null;
}

function dayMonthYear(value) {
  const iso = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!iso) return text(value);
  return `${iso[3]}-${iso[2]}-${iso[1]}`;
}

function monthKey(value) {
  const iso = String(value || "").match(/^(\d{4})-(\d{2})/);
  return iso ? `${iso[1]}-${iso[2]}` : text(value);
}

function barcodeAmounts(message) {
  const parts = String(message || "").split("-").map((part) => part.trim());
  return {
    within: parseAmount(parts[2]),
    after: parseAmount(parts[4]),
  };
}

function historyRows(info) {
  const rows = [];
  for (let index = 1; index <= 13; index += 1) {
    const month = text(info[`gbHistMM${index}`]);
    if (!month) continue;
    const units = parseAmount(info[`gbHistUnits${index}`]);
    const bill = parseAmount(info[`gbHistAssment${index}`]);
    const payment = parseAmount(info[`payment${index}`]);
    let status = null;
    if (bill != null && payment != null) {
      if (bill <= 0 || payment + 0.009 >= bill) status = "paid";
      else if (payment <= 0) status = "unpaid";
      else status = "partial";
    }
    rows.push({ month, units, bill, payment, status });
  }
  return rows.reverse();
}

function fieldsFromCcms(payload) {
  const bill = payload && payload.bill;
  const info = bill && bill.basicInfo;
  if (!info || payload.message !== "Success" || bill.status === false) {
    throw notFound("bill_not_found", text(bill && bill.error) || "Electricity bill was not found.");
  }

  const company = info.companyCharges || {};
  const govt = info.govtCharges || {};
  const meter = (Array.isArray(bill.metersInfo) && bill.metersInfo[0]) || {};
  const barcode = barcodeAmounts(info.barCodeMsg);
  const netBill = parseAmount(info.netBill);
  const surcharge = parseAmount(info.LatePaymentSurcharge);
  const payableWithinDueDate = barcode.within ?? netBill ?? parseAmount(info.currAmntDue);
  const payableAfterDueDate = barcode.after ?? (payableWithinDueDate != null && surcharge != null ? payableWithinDueDate + surcharge : null);
  const address = [info.consumerAddress1, info.consumerAddress2].map(text).filter(Boolean).join(", ");

  return {
    billingMonth: monthKey(info.billMonth),
    issueDate: text(info.issueDate),
    dueDate: dayMonthYear(info.billDueDate),
    payableWithinDueDate,
    payableAfterDueDate,
    lastReading: text(meter.mtrKwhPrsRead),
    previousReading: text(meter.mtrKwhPrvRead),
    units: parseAmount(info.totCurCons) ?? parseAmount(meter.mtrKwhConsump),
    charges: {
      totalAmount: payableWithinDueDate,
      amountAfterDueDate: payableAfterDueDate,
      electricityCharges: parseAmount(company.energyCharges),
      fixedCharges: parseAmount(company.fixedCharges),
      meterRent: parseAmount(company.meterRent),
      gst: parseAmount(govt.gst),
      displayAmount: payableWithinDueDate,
      totalFpa: parseAmount(info.totalFpa),
      latePaymentSurcharge: surcharge,
      currentAmountDue: parseAmount(info.currAmntDue),
      netBill,
    },
    meter: {
      number: text(meter.mtrNo),
      multiplyingFactor: text(meter.mtrKwhMF),
      currentReading: text(meter.mtrKwhPrsRead),
      previousReading: text(meter.mtrKwhPrvRead),
    },
    history: historyRows(bill.histInfo || {}),
    customer: {
      name: text(info.consumerName),
      address: address || null,
    },
    details: {
      tariff: text(info.tariffDescription),
      customerId: text(info.appNo),
      readingDate: text(info.meterReadDate),
      referenceNo: text(info.ckey),
      category: text(info.cons_cat),
      tariffCategory: text(info.tariffCode),
      subdivision: text(info.subDivName),
      sanctionedLoad: text(info.sactionLoad),
      arrears: text(info.arrear),
      installment: text(info.installment),
      adjustments: text(info.billAdj),
      payableTillDate: dayMonthYear(info.billDueDate),
      payableTillAmount: payableWithinDueDate,
      payableAfterLateDate: text(info.reliefDueDate),
      payableAfterLateAmount: payableAfterDueDate,
    },
  };
}

async function fetchCcmsBill(reference) {
  let response;
  try {
    response = await axios.get(BILL_URL, {
      ...httpConfig(),
      params: { reference },
    });
  } catch (cause) {
    const error = upstream("upstream_error", "Could not reach the electricity bill service");
    error.cause = cause;
    throw error;
  }

  if (response.status >= 500 || response.data == null || typeof response.data !== "object") {
    throw upstream("upstream_error", "Electricity bill service returned an unexpected response");
  }
  return fieldsFromCcms(response.data);
}

export { fetchCcmsBill, fieldsFromCcms };
