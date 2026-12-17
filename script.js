
document.addEventListener("DOMContentLoaded", () => {

    // ==========================================
    // 1. ELEMENTS
    // ==========================================

    const $ = id => document.getElementById(id);

    const STORAGE = {
        transactions: "qarzhysanaTransactions",
        savings: "qarzhysanaSavings",
        budget: "qarzhysanaBudget"
    };

    const transactionDialog = $("transactionDialog");
    const historyDialog = $("historyDialog");
    const transactionForm = $("transactionForm");

    // ==========================================
    // 2. STORAGE SYSTEM
    // ==========================================

    function readStorage(key, fallback) {
        try {
            const data = localStorage.getItem(key);
            return data === null ? fallback : JSON.parse(data);
        } catch (error) {
            console.error("Storage error:", error);
            return fallback;
        }
    }

    function writeStorage(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (error) {
            alert("Мәліметтерді сақтау мүмкін болмады!");
            console.error(error);
            return false;
        }
    }

    let transactions = readStorage(STORAGE.transactions, []);

    if (!Array.isArray(transactions)) {
        transactions = [];
    }

    let savings = readStorage(STORAGE.savings, {
        name: "Toyota Camry 50",
        goal: 7000000,
        saved: 0
    });

    if (!savings || typeof savings !== "object") {
        savings = {
            name: "Toyota Camry 50",
            goal: 7000000,
            saved: 0
        };
    }

    let budget = readStorage(STORAGE.budget, {
        income: "",
        expense: "",
        savings: "",
        calculated: false
    });

    if (!budget || typeof budget !== "object") {
        budget = {
            income: "",
            expense: "",
            savings: "",
            calculated: false
        };
    }

    function saveTransactions() {
        return writeStorage(STORAGE.transactions, transactions);
    }

    function saveSavings() {
        return writeStorage(STORAGE.savings, savings);
    }

    function saveBudget() {
        return writeStorage(STORAGE.budget, budget);
    }

    // ==========================================
    // 3. GENERAL FUNCTIONS
    // ==========================================

    function money(value) {
        return Number(value || 0).toLocaleString("kk-KZ") + " ₸";
    }

    function today() {
        const date = new Date();

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function showMessage(element, message, color) {
        if (!element) return;

        element.textContent = message;

        if (color) {
            element.style.color = color;
        }
    }

    // ==========================================
    // 4. DATE
    // ==========================================

    if ($("currentDate")) {
        $("currentDate").textContent =
            new Date().toLocaleDateString("kk-KZ", {
                day: "numeric",
                month: "long",
                year: "numeric"
            });
    }

    if ($("transactionDate")) {
        $("transactionDate").value = today();
    }

    // ==========================================
    // 5. DASHBOARD
    // ==========================================

    function updateDashboard() {
        const income = transactions
            .filter(t => t.type === "income")
            .reduce((sum, t) => sum + Number(t.amount), 0);

        const expense = transactions
            .filter(t => t.type === "expense")
            .reduce((sum, t) => sum + Number(t.amount), 0);

        const balance = income - expense;

        if ($("balance")) {
            $("balance").textContent = money(balance);
        }

        if ($("income")) {
            $("income").textContent = money(income);
        }

        if ($("expense")) {
            $("expense").textContent = money(expense);
        }

        updateChart();
    }

    // ==========================================
    // 6. TRANSACTION ELEMENT
    // ==========================================

    function createTransactionElement(t) {
        const item = document.createElement("div");
        item.className = "transaction-item";

        const info = document.createElement("div");
        info.className = "transaction-info";

        const category = document.createElement("strong");
        category.textContent = t.category || "Басқа";

        const details = document.createElement("small");
        details.textContent =
            (t.note || t.category || "") + " · " + (t.date || "");

        info.append(category, details);

        const amount = document.createElement("strong");

        amount.className = t.type === "income"
            ? "income-text"
            : "expense-text";

        amount.textContent =
            (t.type === "income" ? "+" : "-") + money(t.amount);

        item.append(info, amount);

        return item;
    }

    // ==========================================
    // 7. TRANSACTION LIST
    // ==========================================

    function renderTransactions() {
        const list = $("transactionList");

        if (!list) return;

        list.replaceChildren();

        if (transactions.length === 0) {
            const empty = document.createElement("p");
            empty.className = "empty-state";
            empty.textContent = "Әзірге транзакциялар жоқ.";

            list.appendChild(empty);
            return;
        }

        transactions.slice(0, 5).forEach(t => {
            list.appendChild(createTransactionElement(t));
        });
    }

    // ==========================================
    // 8. ADD TRANSACTION
    // ==========================================

    if ($("addTransaction")) {
        $("addTransaction").addEventListener("click", () => {
            if (transactionDialog) {
                transactionDialog.showModal();
            }
        });
    }

    if ($("closeTransaction")) {
        $("closeTransaction").addEventListener("click", () => {
            transactionDialog?.close();
        });
    }

    if (transactionForm) {
        transactionForm.addEventListener("submit", event => {
            event.preventDefault();

            const type = $("transactionType").value;
            const amount = Number($("transactionAmount").value);
            const category = $("transactionCategory").value;
            const date = $("transactionDate").value;
            const note = $("transactionNote").value.trim();

            if (!Number.isFinite(amount) || amount <= 0) {
                alert("Дұрыс соманы енгіз!");
                return;
            }

            if (!date) {
                alert("Күнді таңда!");
                return;
            }

            const transaction = {
                id: Date.now() + Math.random(),
                type,
                amount,
                category,
                date,
                note
            };

            transactions.unshift(transaction);

            if (!saveTransactions()) {
                transactions.shift();
                return;
            }

            renderTransactions();
            renderHistory();
            updateDashboard();

            transactionForm.reset();

            $("transactionDate").value = today();

            transactionDialog?.close();
        });
    }

    // ==========================================
    // 9. TRANSACTION HISTORY
    // ==========================================

    function renderHistory() {
        const list = $("historyList");

        if (!list) return;

        list.replaceChildren();

        const search = ($("historySearch")?.value || "")
            .toLowerCase();

        const filter = $("historyFilter")?.value || "all";

        const filtered = transactions.filter(t => {
            const text = [
                t.category || "",
                t.note || "",
                t.date || ""
            ].join(" ").toLowerCase();

            return text.includes(search) &&
                (filter === "all" || t.type === filter);
        });

        if (filtered.length === 0) {
            const empty = document.createElement("p");
            empty.className = "empty-state";
            empty.textContent = "Операциялар табылмады.";

            list.appendChild(empty);
            return;
        }

        filtered.forEach(t => {
            const item = document.createElement("div");
            item.className = "history-item";

            item.appendChild(createTransactionElement(t));

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.textContent = "Өшіру";
            deleteButton.className = "delete-transaction";

            deleteButton.addEventListener("click", () => {
                if (!confirm("Операцияны өшіресің бе?")) return;

                const previous = transactions;

                transactions = transactions.filter(
                    transaction => transaction.id !== t.id
                );

                if (!saveTransactions()) {
                    transactions = previous;
                    return;
                }

                renderHistory();
                renderTransactions();
                updateDashboard();
            });

            item.appendChild(deleteButton);
            list.appendChild(item);
        });
    }

    document.querySelectorAll("#showAllTransactions")
        .forEach(button => {
            button.addEventListener("click", () => {
                renderHistory();
                historyDialog?.showModal();
            });
        });

    if ($("closeHistory")) {
        $("closeHistory").addEventListener("click", () => {
            historyDialog?.close();
        });
    }

    if ($("historySearch")) {
        $("historySearch").addEventListener("input", renderHistory);
    }

    if ($("historyFilter")) {
        $("historyFilter").addEventListener("change", renderHistory);
    }

    // ==========================================
    // 10. PERSONAL BUDGET - AUTO SAVE
    // ==========================================

    function calculateBudgetResult() {
        const income = Number(budget.income);
        const expense = Number(budget.expense);
        const savingsAmount = Number(budget.savings);

        if (
            !Number.isFinite(income) ||
            income <= 0 ||
            !Number.isFinite(expense) ||
            expense < 0 ||
            !Number.isFinite(savingsAmount) ||
            savingsAmount < 0 ||
            expense + savingsAmount > income
        ) {
            if ($("remainingMoney")) {
                $("remainingMoney").textContent = "0 ₸";
            }

            if ($("savingRate")) {
                $("savingRate").textContent = "0%";
            }

            showMessage(
                $("budgetMessage"),
                "Мәліметтерді дұрыс енгіз."
            );

            return;
        }

        const remaining = income - expense - savingsAmount;
        const rate = (savingsAmount / income) * 100;

        $("remainingMoney").textContent = money(remaining);
        $("savingRate").textContent = rate.toFixed(1) + "%";

        showMessage(
            $("budgetMessage"),
            remaining > 0
                ? "Жақсы! Бюджетіңде қалған ақша бар."
                : "Барлық ақшаң жоспарланған. Бюджетіңді бақыла!"
        );
    }

    function loadBudget() {
        if ($("monthlyIncome")) {
            $("monthlyIncome").value = budget.income ?? "";
        }

        if ($("monthlyExpense")) {
            $("monthlyExpense").value = budget.expense ?? "";
        }

        if ($("monthlySavings")) {
            $("monthlySavings").value = budget.savings ?? "";
        }

        if (budget.calculated) {
            calculateBudgetResult();
        }
    }

    function collectBudget() {
        budget.income = $("monthlyIncome").value;
        budget.expense = $("monthlyExpense").value;
        budget.savings = $("monthlySavings").value;

        saveBudget();
    }

    [
        "monthlyIncome",
        "monthlyExpense",
        "monthlySavings"
    ].forEach(id => {
        if ($(id)) {
            $(id).addEventListener("input", () => {
                collectBudget();
            });
        }
    });

    if ($("calculateBudget")) {
        $("calculateBudget").addEventListener("click", () => {
            collectBudget();

            const income = Number(budget.income);
            const expense = Number(budget.expense);
            const savingsAmount = Number(budget.savings);

            if (
                !Number.isFinite(income) ||
                income <= 0 ||
                !Number.isFinite(expense) ||
                expense < 0 ||
                !Number.isFinite(savingsAmount) ||
                savingsAmount < 0 ||
                expense + savingsAmount > income
            ) {
                alert("Мәліметтерді дұрыс енгіз. Шығын мен жинақ табыстан аспауы керек.");
                budget.calculated = false;
                saveBudget();
                return;
            }

            budget.calculated = true;

            saveBudget();
            calculateBudgetResult();
        });
    }

    // ==========================================
    // 11. SAVINGS GOAL
    // ==========================================

    function updateSavingsDisplay() {
        const goal = Number(savings.goal) || 0;
        const saved = Number(savings.saved) || 0;

        const percent = goal > 0
            ? Math.min(saved / goal * 100, 100)
            : 0;

        const remaining = Math.max(goal - saved, 0);

        if ($("goalName")) {
            $("goalName").textContent = savings.name;
        }

        if ($("goalAmount")) {
            $("goalAmount").textContent = money(goal);
        }

        if ($("savedAmount")) {
            $("savedAmount").textContent = money(saved);
        }

        if ($("progressPercent")) {
            $("progressPercent").textContent =
                percent.toFixed(1) + "%";
        }

        if ($("savingsProgress")) {
            $("savingsProgress").style.width = percent + "%";
        }

        if ($("savingsRemaining")) {
            $("savingsRemaining").textContent =
                "Қалғаны: " + money(remaining);
        }

        if ($("goalNameInput")) {
            $("goalNameInput").value = savings.name;
        }

        if ($("goalTargetInput")) {
            $("goalTargetInput").value = goal || "";
        }
    }

    if ($("saveGoalSettings")) {
        $("saveGoalSettings").addEventListener("click", () => {
            const name = $("goalNameInput").value.trim();
            const goal = Number($("goalTargetInput").value);

            if (!name || !Number.isFinite(goal) || goal <= 0) {
                alert("Мақсат атауы мен сомасын дұрыс енгіз!");
                return;
            }

            const previous = { ...savings };

            savings.name = name;
            savings.goal = goal;

            if (!saveSavings()) {
                savings = previous;
                return;
            }

            updateSavingsDisplay();

            showMessage(
                $("savingsMessage"),
                "✓ Мақсат сәтті сақталды!",
                "green"
            );
        });
    }

    if ($("addSavings")) {
        $("addSavings").addEventListener("click", () => {
            const input = $("savingsContribution");
            const amount = Number(input.value);

            if (!Number.isFinite(amount) || amount <= 0) {
                alert("Қосатын соманы дұрыс енгіз!");
                return;
            }

            const previous = Number(savings.saved) || 0;

            savings.saved = previous + amount;

            if (!saveSavings()) {
                savings.saved = previous;
                return;
            }

            updateSavingsDisplay();
            input.value = "";

            showMessage(
                $("savingsMessage"),
                savings.saved >= savings.goal
                    ? "🎉 Құттықтаймыз! Мақсатыңа жеттің!"
                    : "✓ " + money(amount) + " жинаққа қосылды!",
                "green"
            );
        });
    }

    // ==========================================
    // 12. CHART
    // ==========================================

    let financeChart = null;

    function updateChart() {
        const canvas = $("financeChart");

        if (!canvas || typeof Chart === "undefined") return;

        const period = $("chartPeriod")?.value || "week";
        const days = period === "week" ? 7 : 30;

        const labels = [];
        const incomeData = [];
        const expenseData = [];

        for (let i = days - 1; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);

            const dateString = [
                date.getFullYear(),
                String(date.getMonth() + 1).padStart(2, "0"),
                String(date.getDate()).padStart(2, "0")
            ].join("-");

            labels.push(
                date.toLocaleDateString("kk-KZ", {
                    day: "numeric",
                    month: "short"
                })
            );

            const daily = transactions.filter(
                t => t.date === dateString
            );

            incomeData.push(
                daily
                    .filter(t => t.type === "income")
                    .reduce((sum, t) => sum + Number(t.amount), 0)
            );

            expenseData.push(
                daily
                    .filter(t => t.type === "expense")
                    .reduce((sum, t) => sum + Number(t.amount), 0)
            );
        }

        if (financeChart) {
            financeChart.destroy();
        }

        financeChart = new Chart(canvas, {
            type: "bar",

            data: {
                labels,
                datasets: [
                    {
                        label: "Кіріс",
                        data: incomeData,
                        backgroundColor: "#16a36a",
                        borderRadius: 6
                    },
                    {
                        label: "Шығыс",
                        data: expenseData,
                        backgroundColor: "#e65b62",
                        borderRadius: 6
                    }
                ]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                plugins: {
                    legend: {
                        position: "bottom"
                    }
                },

                scales: {
                    y: {
                        beginAtZero: true
                    }
                }
            }
        });
    }

    if ($("chartPeriod")) {
        $("chartPeriod").addEventListener("change", updateChart);
    }

    // ==========================================
    // 13. AI CHAT - FIXED
    // ==========================================

    const chatMessages = $("chatMessages");
    const chatInput = $("chatInput");
    const sendMessageButton = $("sendMessage");

    function addMessage(text, sender) {
        if (!chatMessages) return;

        const message = document.createElement("div");

        message.className = sender === "user"
            ? "user-message"
            : "bot-message";

        message.textContent = text;

        chatMessages.appendChild(message);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    async function sendChatMessage() {
        const question = chatInput?.value.trim();

        if (!question) return;

        addMessage(question, "user");
        chatInput.value = "";

        const loading = document.createElement("div");
        loading.className = "bot-message";
        loading.textContent = "AI жауап дайындауда...";

        chatMessages?.appendChild(loading);

        if (sendMessageButton) {
            sendMessageButton.disabled = true;
        }

        // Деректерді тікелей localStorage ішінен қайта оқимыз
        const currentTransactions = readStorage(
            STORAGE.transactions,
            []
        );

        const currentSavings = readStorage(
            STORAGE.savings,
            savings
        );

        const currentBudget = readStorage(
            STORAGE.budget,
            budget
        );

        const safeTransactions = Array.isArray(currentTransactions)
            ? currentTransactions
            : [];

        // Соңғы кіріс
        const lastIncome = safeTransactions.find(
            t => t && t.type === "income"
        ) || null;

        // Жалпы кіріс
        const totalIncome = safeTransactions
            .filter(t => t && t.type === "income")
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        // Жалпы шығыс
        const totalExpense = safeTransactions
            .filter(t => t && t.type === "expense")
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        // AI-ға жіберілетін толық деректер
        const financialData = {
            transactions: safeTransactions,
            budget: currentBudget,
            savings: currentSavings,

            totalIncome,
            totalExpense,

            balance: totalIncome - totalExpense,

            lastIncome
        };

        // Тексеру үшін Console-ға шығару
        console.log(
            "AI-ҒА ЖІБЕРІЛЕТІН ДЕРЕКТЕР:",
            financialData
        );

        try {
            const response = await fetch("/api/chat", {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    question: question,
                    financialData: financialData
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Сервер қатесі");
            }

            loading.remove();

            addMessage(
                data.answer || data.message || "Жауап алынбады.",
                "bot"
            );

        } catch (error) {
            loading.remove();

            addMessage(
                "AI қатесі: " + error.message,
                "bot"
            );

        } finally {
            if (sendMessageButton) {
                sendMessageButton.disabled = false;
            }

            chatInput?.focus();
        }
    }

    if (sendMessageButton) {
        sendMessageButton.addEventListener("click", sendChatMessage);
    }

    if (chatInput) {
        chatInput.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                sendChatMessage();
            }
        });
    }

    // ==========================================
    // 14. START APPLICATION
    // ==========================================

    loadBudget();
    renderTransactions();
    renderHistory();
    updateDashboard();
    updateSavingsDisplay();

    console.log("QARZHYSANA: барлық жүйе іске қосылды!");

});
