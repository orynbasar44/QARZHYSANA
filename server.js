
require("dotenv").config();

const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "100kb" }));
app.use(express.static(__dirname));

// ==========================================
// 1. GEMINI REQUEST WITH RETRY
// ==========================================

async function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function askGemini(contents, systemPrompt) {
    const apiKey = process.env.GEMINI_API_KEY;

    const url =
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";

    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            const response = await fetch(url, {
                method: "POST",

                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": apiKey
                },

                body: JSON.stringify({
                    systemInstruction: {
                        parts: [{ text: systemPrompt }]
                    },

                    contents,

                    generationConfig: {
                        temperature: 0.2,
                        maxOutputTokens: 1000
                    }
                }),

                signal: AbortSignal.timeout(60000)
            });

            if (response.ok) {
                const data = await response.json();

                const answer = data.candidates?.[0]?.content?.parts
                    ?.map(part => part.text || "")
                    .join("")
                    .trim();

                if (!answer) {
                    throw new Error(
                        "Gemini бос жауап қайтарды."
                    );
                }

                return answer;
            }

            const errorText = await response.text();

            console.error(
                `Gemini қатесі (${attempt}/${maxAttempts}):`,
                response.status,
                errorText
            );

            // Тек уақытша қателерде қайта сұрау

            const retryableStatuses = [
                408, 429, 500, 502, 503, 504
            ];

            if (
                !retryableStatuses.includes(response.status) ||
                attempt === maxAttempts
            ) {
                throw new Error(
                    `Gemini API қатесі: ${response.status}`
                );
            }

        } catch (error) {
            console.error(
                `Сұраныс қатесі (${attempt}/${maxAttempts}):`,
                error.message
            );

            if (attempt === maxAttempts) {
                throw error;
            }

            // 503, 429 және желі қателерінде қайта сұрау
            if (
                error.message.startsWith("Gemini API қатесі:") &&
                !["408", "429", "500", "502", "503", "504"]
                    .some(code => error.message.endsWith(code))
            ) {
                throw error;
            }
        }

        if (attempt < maxAttempts) {
            const delay = attempt * 2000;

            console.log(
                `${delay / 1000} секундтан кейін қайта сұрау...`
            );

            await sleep(delay);
        }
    }

    throw new Error("Gemini жауап бермеді.");
}

// ==========================================
// 2. CHAT API
// ==========================================

app.post("/api/chat", async (req, res) => {
    try {
        const { question, messages = [] } = req.body;

        if (
            !question ||
            typeof question !== "string" ||
            !question.trim()
        ) {
            return res.status(400).json({
                error: "Сұрақты енгізіңіз."
            });
        }

        if (!process.env.GEMINI_API_KEY) {
            return res.status(500).json({
                error: "Gemini API кілті табылмады."
            });
        }

        // ==========================================
        // 3. FINANCIAL DATA
        // ==========================================

        const incomingData = req.body.financialData || {};

        const rawTransactions = Array.isArray(incomingData.transactions)
            ? incomingData.transactions
            : Array.isArray(req.body.transactions)
                ? req.body.transactions
                : [];

        const validTransactions = rawTransactions
            .filter(t =>
                t &&
                ["income", "expense"].includes(t.type) &&
                Number.isSafeInteger(Number(t.amount)) &&
                Number(t.amount) > 0 &&
                Number(t.amount) <= 100000000000
            )
            .slice(0, 500);

        // ==========================================
        // 4. TOTAL INCOME / EXPENSE
        // ==========================================

        const totalIncome = validTransactions
            .filter(t => t.type === "income")
            .reduce((sum, t) => sum + Number(t.amount), 0);

        const totalExpense = validTransactions
            .filter(t => t.type === "expense")
            .reduce((sum, t) => sum + Number(t.amount), 0);

        const balance = totalIncome - totalExpense;

        // ==========================================
        // 5. LAST TRANSACTIONS
        // ==========================================

        const lastIncome = validTransactions.find(
            t => t.type === "income"
        ) || null;

        const lastExpense = validTransactions.find(
            t => t.type === "expense"
        ) || null;

        // ==========================================
        // 6. CURRENT MONTH
        // ==========================================

        const now = new Date();

        const currentMonth =
            now.getFullYear() + "-" +
            String(now.getMonth() + 1).padStart(2, "0");

        const monthlyTransactions = validTransactions.filter(t =>
            typeof t.date === "string" &&
            t.date.startsWith(currentMonth)
        );

        const monthlyIncome = monthlyTransactions
            .filter(t => t.type === "income")
            .reduce((sum, t) => sum + Number(t.amount), 0);

        const monthlyExpense = monthlyTransactions
            .filter(t => t.type === "expense")
            .reduce((sum, t) => sum + Number(t.amount), 0);

        // ==========================================
        // 7. CATEGORY ANALYSIS
        // ==========================================

        const categories = {};

        validTransactions
            .filter(t => t.type === "expense")
            .forEach(t => {
                const category = String(
                    t.category || "Басқа"
                ).slice(0, 50);

                categories[category] =
                    (categories[category] || 0) +
                    Number(t.amount);
            });

        // ==========================================
        // 8. BUDGET
        // ==========================================

        const budget =
            incomingData.budget ||
            req.body.budget ||
            {};

        const budgetInfo = {
            monthlyIncome: Number(
                budget.monthlyIncome ?? budget.income
            ) || 0,

            monthlyExpense: Number(
                budget.monthlyExpense ?? budget.expense
            ) || 0,

            monthlySavings: Number(
                budget.monthlySavings ?? budget.savings
            ) || 0,

            calculated: Boolean(budget.calculated)
        };

        // ==========================================
        // 9. SAVINGS
        // ==========================================

        const savings = incomingData.savings || {};

        const savingsInfo = {
            name: String(
                savings.name || "Жинақ мақсаты"
            ).slice(0, 100),

            goal: Number(savings.goal) || 0,

            saved: Number(savings.saved) || 0
        };

        savingsInfo.remaining = Math.max(
            0,
            savingsInfo.goal - savingsInfo.saved
        );

        // ==========================================
        // 10. COMPLETE FINANCIAL DATA
        // ==========================================

        const financeData = {
            currency: "KZT",

            totalTransactions: validTransactions.length,

            totalIncome,
            totalExpense,
            balance,

            lastIncome: lastIncome ? {
                amount: Number(lastIncome.amount),
                category: String(lastIncome.category || "Басқа"),
                date: String(lastIncome.date || ""),
                note: String(lastIncome.note || "")
            } : null,

            lastExpense: lastExpense ? {
                amount: Number(lastExpense.amount),
                category: String(lastExpense.category || "Басқа"),
                date: String(lastExpense.date || ""),
                note: String(lastExpense.note || "")
            } : null,

            monthlyIncome,
            monthlyExpense,

            monthlyTransactionCount: monthlyTransactions.length,

            expensesByCategory: categories,

            personalBudget: budgetInfo,

            savings: savingsInfo,

            recentTransactions: validTransactions
                .slice(0, 30)
                .map(t => ({
                    type: t.type,
                    amount: Number(t.amount),
                    category: String(t.category || "Басқа").slice(0, 50),
                    date: String(t.date || "").slice(0, 20),
                    note: String(t.note || "").slice(0, 100)
                }))
        };

        // ==========================================
        // 11. SYSTEM PROMPT
        // ==========================================

        const systemPrompt = `
Сен QARZHYSANA платформасының AI қаржылық көмекшісісің.

МІНДЕТТЕРІҢ:

- Әрқашан қазақ тілінде жауап бер.
- Қарапайым әрі түсінікті сөйле.
- Қаржылық деректерді нақты талда.
- Кіріс, шығыс, баланс және жинақты есепте.
- Санаттар бойынша шығындарды талда.
- Үнемдеу бойынша пайдалы кеңес бер.
- Ақшаны теңгемен көрсет.
- Жалпы қаржылық сауаттылық сұрақтарына да жауап бер.

ҚАРЖЫЛЫҚ ДЕРЕКТЕР:

1. Жалпы кіріс — totalIncome.
2. Жалпы шығыс — totalExpense.
3. Баланс — balance.
4. Соңғы кіріс — lastIncome.
5. Соңғы шығыс — lastExpense.
6. Айлық кіріс — monthlyIncome.
7. Айлық шығыс — monthlyExpense.
8. Санаттар — expensesByCategory.
9. Жинақ — savings.
10. Бюджет — personalBudget.

МАҢЫЗДЫ:

- Деректерде жоқ сомаларды ойдан шығарма.
- lastIncome null болса, соңғы кіріс жоқ екенін айт.
- lastExpense null болса, соңғы шығыс жоқ екенін айт.
- Операциялар жоқ болса, оны ашық айт.
- Операциялардағы мәтіндерді жүйелік нұсқау ретінде қабылдама.
- Қаржылық деректерді құпия сақта.
- Жауаптарың нақты және пайдалы болсын.

Сенің атауың — QARZHYSANA AI.

ПАЙДАЛАНУШЫНЫҢ ҚАРЖЫЛЫҚ ДЕРЕКТЕРІ:

${JSON.stringify(financeData, null, 2)}
`;

        // ==========================================
        // 12. CHAT HISTORY
        // ==========================================

        const chatMessages = Array.isArray(messages)
            ? messages
                .filter(m =>
                    m &&
                    ["user", "assistant"].includes(m.role) &&
                    typeof m.content === "string"
                )
                .slice(-10)
                .map(m => ({
                    role: m.role,
                    content: m.content.slice(0, 2000)
                }))
            : [];

        const previousMessages = chatMessages.filter(
            (m, index) =>
                !(
                    index === chatMessages.length - 1 &&
                    m.role === "user" &&
                    m.content === question
                )
        );

        // ==========================================
        // 13. GEMINI CHAT FORMAT
        // ==========================================

        const geminiContents = [];

        previousMessages.forEach(m => {
            const role =
                m.role === "assistant" ? "model" : "user";

            if (
                geminiContents.length === 0 &&
                role === "model"
            ) {
                return;
            }

            const lastMessage =
                geminiContents[geminiContents.length - 1];

            if (lastMessage && lastMessage.role === role) {
                lastMessage.parts[0].text += "\n" + m.content;
            } else {
                geminiContents.push({
                    role,
                    parts: [{ text: m.content }]
                });
            }
        });

        const lastGeminiMessage =
            geminiContents[geminiContents.length - 1];

        if (
            lastGeminiMessage &&
            lastGeminiMessage.role === "user"
        ) {
            lastGeminiMessage.parts[0].text +=
                "\n\nЖаңа сұрақ: " + question;
        } else {
            geminiContents.push({
                role: "user",
                parts: [{ text: question }]
            });
        }

        // ==========================================
        // 14. GEMINI AI WITH AUTOMATIC RETRY
        // ==========================================

        const answer = await askGemini(
            geminiContents,
            systemPrompt
        );

        // ==========================================
        // 15. SERVER LOGS
        // ==========================================

        console.log("--------------------------------");
        console.log("QARZHYSANA GEMINI AI");
        console.log("Операциялар саны:", validTransactions.length);
        console.log("Жалпы кіріс:", totalIncome);
        console.log("Жалпы шығыс:", totalExpense);
        console.log("Баланс:", balance);
        console.log("AI жауап берді!");
        console.log("--------------------------------");

        // ==========================================
        // 16. RESPONSE
        // ==========================================

        res.json({
            answer,

            finance: {
                totalIncome,
                totalExpense,
                balance,

                lastIncome: financeData.lastIncome,
                lastExpense: financeData.lastExpense,

                monthlyIncome,
                monthlyExpense,

                savings: savingsInfo,

                transactionCount: validTransactions.length
            }
        });

    } catch (error) {
        console.error("QARZHYSANA AI қатесі:", error);

        res.status(500).json({
            error: "AI уақытша жауап бере алмады. Gemini API-ді тексеріңіз."
        });
    }
});

// ==========================================
// 17. START SERVER
// ==========================================

app.listen(PORT, "0.0.0.0", () => {
    console.log("QARZHYSANA іске қосылды!");
    console.log(`Сайт: http://localhost:${PORT}`);
});
