"use client";

import { useState } from "react";
import * as pdfjsLib from "pdfjs-dist";

/* ================= TYPES ================= */

type Transaction = {
  date: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  category: string;
};

/* ================= CATEGORY RULES ================= */

const CATEGORY_RULES: { [key: string]: string } = {
  swiggy: "Food",
  zomato: "Food",
  uber: "Transport",
  petrol: "Transport",
  fuel: "Transport",
  netflix: "Subscriptions",
  recharge: "Subscriptions",
  amazon: "Shopping",
  flipkart: "Shopping",
  electricity: "Utilities",
  bill: "Utilities",
};

/* ================= TRANSFER DETECTION ================= */

function isTransfer(description: string): boolean {
  const text = description.toLowerCase();
  return (
    text.includes("upi") ||
    text.includes("gpay") ||
    text.includes("paytm") ||
    text.includes("imps") ||
    text.includes("neft") ||
    text.includes("rtgs")
  );
}

function detectCategory(description: string): string {
  if (isTransfer(description)) return "Transfer";

  const text = description.toLowerCase();
  for (const key in CATEGORY_RULES) {
    if (text.includes(key)) return CATEGORY_RULES[key];
  }
  return "Other";
}

/* ================= PDF TEXT EXTRACTION ================= */

async function extractTextFromPDF(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  let text = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    text += content.items.map((i: any) => i.str).join(" ") + "\n";
  }
  return text;
}

/* ================= MAIN ================= */

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selectedCategory, setSelectedCategory] =
    useState<string | null>(null);

  /* ================= FILE HANDLER ================= */

  async function handleFileUpload(file: File) {
    setFile(file);
    setSelectedCategory(null);

    // CSV
    if (file.name.endsWith(".csv")) {
      const reader = new FileReader();
      reader.onload = (e) => parseCSVText(e.target?.result as string);
      reader.readAsText(file);
      return;
    }

    // PDF
    if (file.name.endsWith(".pdf")) {
      try {
        const text = await extractTextFromPDF(file);

        if (!text || text.length < 50) {
          alert(
            "This PDF appears to be scanned. OCR support will be added later."
          );
          return;
        }

        parsePDFText(text);
      } catch {
        alert("Unable to read PDF. Please try CSV.");
      }
      return;
    }

    alert("Unsupported file format");
  }

  /* ================= PARSERS ================= */

  function parseCSVText(text: string) {
    const rows = text.trim().split("\n").slice(1);

    const parsed = rows.map((line) => {
      const [date, description, debit, credit, balance] =
        line.split(",");

      return {
        date,
        description,
        debit: Number(debit || 0),
        credit: Number(credit || 0),
        balance: Number(balance || 0),
        category: detectCategory(description),
      };
    });

    setTransactions(parsed);
  }

  function parsePDFText(text: string) {
    const lines = text.split("\n");
    const parsed: Transaction[] = [];

    lines.forEach((line) => {
      const match = line.match(
        /(\d{2}\/\d{2}\/\d{4})\s+(.*?)\s+(-?\d+\.?\d*)/
      );

      if (match) {
        const [, date, description, amount] = match;
        const value = Number(amount);

        parsed.push({
          date,
          description,
          debit: value < 0 ? Math.abs(value) : 0,
          credit: value > 0 ? value : 0,
          balance: 0,
          category: detectCategory(description),
        });
      }
    });

    if (parsed.length === 0) {
      alert(
        "Could not reliably parse this PDF. Please upload CSV for accuracy."
      );
      return;
    }

    setTransactions(parsed);
  }

  /* ================= CALCULATIONS ================= */

  const totalIncome = transactions.reduce(
    (sum, t) => sum + t.credit,
    0
  );

  const totalSpent = transactions.reduce(
    (sum, t) =>
      t.debit > 0 && t.category !== "Transfer"
        ? sum + t.debit
        : sum,
    0
  );

  const categoryTotals: { [key: string]: number } = {};
  transactions.forEach((t) => {
    if (t.debit > 0) {
      categoryTotals[t.category] =
        (categoryTotals[t.category] || 0) + t.debit;
    }
  });

  const filteredTransactions = selectedCategory
    ? transactions.filter(
        (t) => t.category === selectedCategory && t.debit > 0
      )
    : [];

  /* ================= UI ================= */

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-200 to-gray-300 p-10">
      <h1 className="text-3xl font-extrabold mb-8 text-gray-900">
        Personal Finance Intelligence
      </h1>

      <div className="bg-white p-6 rounded-2xl shadow-md mb-10">
        <div className="flex justify-between mb-2">
          <span className="font-semibold text-gray-900">
            Monthly Spending Status
          </span>
          <span className="font-extrabold text-gray-900">
            ₹{totalSpent.toLocaleString()}
          </span>
        </div>
        <div className="w-full bg-gray-300 h-4 rounded-full">
          <div
            className="h-4 rounded-full bg-blue-600"
            style={{
              width: `${Math.min(
                100,
                totalIncome > 0
                  ? (totalSpent / totalIncome) * 100
                  : 0
              )}%`,
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 mb-12">
        <StatCard
          title="Total Income"
          value={`₹${totalIncome.toLocaleString()}`}
        />
        <StatCard
          title="Total Spent (Excludes Transfers)"
          value={`₹${totalSpent.toLocaleString()}`}
          danger
        />
      </div>

      <div className="bg-white p-8 rounded-2xl border-2 border-dashed border-gray-400 mb-12">
        <label className="flex flex-col items-center justify-center h-36 cursor-pointer rounded-xl bg-gray-50 hover:bg-gray-100">
          <span className="text-5xl mb-3">📂</span>
          <span className="text-sm font-medium text-gray-900">
            Upload CSV or PDF
          </span>
          <input
            type="file"
            className="hidden"
            accept=".csv,.pdf"
            onChange={(e) =>
              e.target.files?.[0] &&
              handleFileUpload(e.target.files[0])
            }
          />
        </label>
        {file && (
          <p className="mt-4 text-green-700 font-medium">
            ✅ {file.name} uploaded
          </p>
        )}
      </div>

      <div className="bg-white p-8 rounded-2xl shadow-md mb-12">
        <h2 className="text-xl font-bold mb-6 text-gray-900">
          Spending by Category
        </h2>

        {Object.entries(categoryTotals).map(
          ([category, amount]) => (
            <CategoryBar
              key={category}
              label={category}
              amount={`₹${amount.toLocaleString()}`}
              percent={
                totalSpent > 0 && category !== "Transfer"
                  ? Math.round((amount / totalSpent) * 100)
                  : 0
              }
              active={selectedCategory === category}
              onClick={() =>
                setSelectedCategory(
                  selectedCategory === category
                    ? null
                    : category
                )
              }
            />
          )
        )}
      </div>

      {selectedCategory && (
        <div className="bg-white p-8 rounded-2xl shadow-md">
          <h2 className="text-xl font-bold mb-4 text-gray-900">
            {selectedCategory} Transactions
          </h2>

          <table className="w-full text-sm border border-gray-300">
            <thead className="bg-gray-200 text-gray-900">
              <tr>
                <th className="border p-2">Date</th>
                <th className="border p-2">Description</th>
                <th className="border p-2">Amount</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.map((t, i) => (
                <tr key={i} className="hover:bg-gray-100">
                  <td className="border p-2">{t.date}</td>
                  <td className="border p-2">
                    {t.description}
                  </td>
                  <td className="border p-2 text-red-600 font-medium">
                    ₹{t.debit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ================= COMPONENTS ================= */

function StatCard({
  title,
  value,
  danger = false,
}: {
  title: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <div className="bg-white p-6 rounded-2xl shadow-md">
      <p className="text-sm font-medium text-gray-700 mb-2">
        {title}
      </p>
      <p
        className={`text-3xl font-extrabold ${
          danger ? "text-red-600" : "text-gray-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function CategoryBar({
  label,
  amount,
  percent,
  active,
  onClick,
}: {
  label: string;
  amount: string;
  percent: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`mb-6 cursor-pointer p-3 rounded-lg transition ${
        active ? "bg-blue-50" : "hover:bg-gray-100"
      }`}
    >
      <div className="flex justify-between mb-2">
        <span className="font-semibold text-gray-900">
          {label}
        </span>
        <span className="font-medium text-gray-800">
          {amount}
        </span>
      </div>
      <div className="w-full bg-gray-300 h-3 rounded-full">
        <div
          className="bg-blue-600 h-3 rounded-full"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
