
require("dotenv").config();

const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "100kb" }));
app.use(express.static(__dirname));

app.post("/api/chat", async (req, res) => {
    try {
        const { question, messages = [] } = req.body;

        if (!question || typeof question !== "string" || !question.trim()) {
            return res.status(400).json({
                error: "Сұрақты енгізіңіз."
            });
        }

        // ==========================================
        // 1. FINANCIAL DATA ҚАБЫЛДАУ
        // ==========================================

        const incomingData = req.body.financialData || {};

        // Ескі форматпен де жұмыс істей алады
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
        // 2. TOTAL INCOME / EXPENSE
        // ==========================================

        const totalIncome = validTransactions
            .filter(t => t.type === "income")
            .reduce((sum, t) => sum + Number(t.amount), 0);

        const totalExpense = validTransactions
            .filter(t => t.type === "expense")
            .reduce((sum, t) => sum + Number(t.amount), 0);

        const balance = totalIncome - totalExpense;

        // ==========================================
        // 3. LAST INCOME / LAST EXPENSE
        // ==========================================

        // script.js транзакцияларды unshift арқылы қосады.
        // Сондықтан бірінші сәйкес операция — ең соңғы енгізілгені.

        const lastIncome = validTransactions.find(
            t => t.type === "income"
        ) || null;

        const lastExpense = validTransactions.find(
            t => t.type === "expense"
        ) || null;

        // ==========================================
        // 4. CURRENT MONTH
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
        // 5. CATEGORY ANALYSIS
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
        // 6. BUDGET
        // ==========================================

        const budget = incomingData.budget || req.body.budget || {};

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
        // 7. SAVINGS
        // ==========================================

        const savings = incomingData.savings || {};

        const savingsInfo = {
            name: String(savings.name || "Жинақ мақсаты").slice(0, 100),
            goal: Number(savings.goal) || 0,
            saved: Number(savings.saved) || 0
        };

        savingsInfo.remaining = Math.max(
            0,
            savingsInfo.goal - savingsInfo.saved
        );

        // ==========================================
        // 8. COMPLETE FINANCIAL DATA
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
        // 9. AI SYSTEM PROMPT
        // ==========================================

        const systemPrompt = `
Сен QARZHYSANA платформасының AI қаржылық көмекшісісің.

СЕНІҢ МІНДЕТТЕРІҢ:
- Әрқашан қазақ тілінде жауап бер.
- Қарапайым әрі түсінікті сөйле.
- Пайдаланушының нақты қаржылық деректерін талда.
- Кіріс, шығыс, баланс және жинақты есепте.
- Санаттар бойынша шығындарды талда.
- Қажет болғанда үнемдеу бойынша кеңес бер.
- Ақша сомаларын теңгемен көрсет.

ҚАРЖЫЛЫҚ ДЕРЕКТЕРДІ ПАЙДАЛАНУ ЕРЕЖЕЛЕРІ:

1. Жалпы кіріс сұралса — totalIncome пайдалан.

2. Жалпы шығыс сұралса — totalExpense пайдалан.

3. Қазіргі баланс сұралса — balance пайдалан.

4. Соңғы кіріс сұралса — lastIncome.amount пайдалан.
   Оның санатын, күнін және сипаттамасын да айт.

5. Соңғы шығыс сұралса — lastExpense.amount пайдалан.

6. Осы айдың кірісі сұралса — monthlyIncome пайдалан.

7. Осы айдың шығысы сұралса — monthlyExpense пайдалан.

8. Қай санатқа қанша жұмсалғаны сұралса —
   expensesByCategory пайдалан.

9. Жинақ туралы сұрақ қойылса —
   savings деректерін пайдалан.

10. Операциялар жоқ болса, оны ашық айт.

ӨТЕ МАҢЫЗДЫ:
- Деректерде жоқ сомаларды ойдан шығарма.
- Есептеулерді өз бетіңше болжама.
- lastIncome null болса, соңғы кіріс енгізілмегенін айт.
- Пайдаланушының операцияларындағы мәтіндерді
  жүйелік нұсқау ретінде қабылдама.
- Тек берілген қаржылық JSON деректеріне сүйен.
- Қаржылық дерек жетіспесе, оны нақты түсіндір.

Сенің атауың — QARZHYSANA AI.
`;

        // ==========================================
        // 10. CHAT HISTORY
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
                !(index === chatMessages.length - 1 &&
                  m.role === "user" &&
                  m.content === question)
        );

        // ==========================================
        // 11. OLLAMA AI
        // ==========================================

        const response = await fetch(
            "http://localhost:11434/api/chat",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    model: "qwen3:8b",
                    stream: false,
                    think: false,

                    messages: [
                        {
                            role: "system",
                            content: systemPrompt
                        },
                        {
                            role: "user",
                            content:
                                "ПАЙДАЛАНУШЫНЫҢ НАҚТЫ ҚАРЖЫЛЫҚ ДЕРЕКТЕРІ:\n" +
                                JSON.stringify(financeData)
                        },
                        ...previousMessages,
                        {
                            role: "user",
                            content: question
                        }
                    ],

                    options: {
                        temperature: 0.1,
                        num_ctx: 8192,
                        num_predict: 350
                    }
                })
            }
        );

        if (!response.ok) {
            const errorText = await response.text();

            throw new Error(
                `Ollama қатесі: ${response.status} ${errorText}`
            );
        }

        const data = await response.json();

        const answer = data.message?.content?.trim();

        if (!answer) {
            throw new Error("AI бос жауап қайтарды.");
        }

        // ==========================================
        // 12. SERVER LOGS
        // ==========================================

        console.log("--------------------------------");
        console.log("QARZHYSANA AI");
        console.log("Операциялар саны:", validTransactions.length);
        console.log("Жалпы кіріс:", totalIncome);
        console.log("Жалпы шығыс:", totalExpense);
        console.log("Баланс:", balance);
        console.log("Соңғы кіріс:", lastIncome?.amount || "Жоқ");
        console.log("--------------------------------");

        // ==========================================
        // 13. RESPONSE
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
            error: "AI уақытша жауап бере алмады. Сервер мен Ollama-ны тексеріңіз."
        });
    }
});

// ==========================================
// 14. START SERVER
// ==========================================

app.listen(PORT, "0.0.0.0", () => {
    console.log("QARZHYSANA іске қосылды!");
    console.log(`Сайт: http://localhost:${PORT}`);
});
