/* ==========================================================================
   TechFix IT Helpdesk v2.0 - Core Script
   Developed by Şeydanur Uçan
   ========================================================================== */

Parse.initialize("Wh9Z2rZHiOS9RKjFe8jO2m4jlHD2alDBR8mWbWBn", "smXszSnygGDpyOsf7bo2wh4wGuOBNmt62h2wpoSg");
Parse.serverURL = "https://parseapi.back4app.com/";
const TicketObject = Parse.Object.extend("Ticket");

let allTickets = [];
let filteredTickets = [];
let categoryChartInstance = null;
let dailyChartInstance = null;
let currentEditingDetailId = null;

document.addEventListener("DOMContentLoaded", () => {
    initLiveClock();
    checkAuthStatus();

    document.getElementById("ticketForm").addEventListener("submit", handleFormSubmit);
});

/* ================= AUTHENTICATION LOGIC ================= */

function checkAuthStatus() {
    const currentUser = Parse.User.current();
    if (currentUser) {
        document.getElementById("authModal").style.display = "none";
        document.getElementById("appWrapper").style.display = "block";
        
        const username = currentUser.get("username") || "Kullanıcı";
        document.getElementById("navUserName").innerText = username;
        document.getElementById("welcomeUserName").innerText = username;

        fetchTickets();
    } else {
        document.getElementById("authModal").style.display = "flex";
        document.getElementById("appWrapper").style.display = "none";
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const userVal = document.getElementById("loginUsername").value.trim();
    const passVal = document.getElementById("loginPassword").value.trim();

    try {
        await Parse.User.logIn(userVal, passVal);
        showToast("Giriş başarılı!", true);
        checkAuthStatus();
    } catch (error) {
        console.error("Giriş hatası:", error);
        try {
            const user = new Parse.User();
            user.set("username", userVal);
            user.set("password", passVal);
            await user.signUp();
            showToast("Yeni kullanıcı oluşturuldu ve giriş yapıldı!", true);
            checkAuthStatus();
        } catch (signUpError) {
            showToast("Giriş başarısız: " + error.message, false);
        }
    }
}

async function handleLogout() {
    try {
        await Parse.User.logOut();
        showToast("Çıkış yapıldı.", true);
        checkAuthStatus();
    } catch (error) {
        showToast("Çıkış yapılırken hata oluştu.", false);
    }
}

/* ================= CLOCK & TOAST ================= */

function initLiveClock() {
    function updateClock() {
        const now = new Date();
        const optionsDate = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' };
        const dateStr = now.toLocaleDateString('tr-TR', optionsDate);
        const timeStr = now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
        
        document.getElementById("clockText").innerText = `${dateStr} | ${timeStr}`;
    }
    updateClock();
    setInterval(updateClock, 10000);
}

function showToast(message, isSuccess = true) {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast ${isSuccess ? 'toast-success' : 'toast-error'}`;
    toast.innerHTML = `${isSuccess ? '✅' : '❌'} ${message}`;

    container.appendChild(toast);

    setTimeout(() => toast.classList.add("show"), 100);

    setTimeout(() => {
        toast.classList.remove("show");
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

/* ================= TICKET OPERATIONS ================= */

async function fetchTickets() {
    const query = new Parse.Query(TicketObject);
    query.descending("createdAt");
    
    try {
        const results = await query.find();
        allTickets = results.map(item => ({
            id: item.id,
            personel: item.get("personel") || "Bilinmiyor",
            baslik: item.get("baslik") || "",
            kategori: item.get("kategori") || "Donanım",
            oncelik: item.get("oncelik") || "Düşük",
            durum: item.get("durum") || "Beklemede",
            btPersoneli: item.get("btPersoneli") || "Atanmadı",
            aciklama: item.get("aciklama") || "",
            cozumNotu: item.get("cozumNotu") || "",
            createdAt: item.createdAt,
            updatedAt: item.updatedAt
        }));

        filteredTickets = [...allTickets];
        renderUI();
    } catch (error) {
        console.error("Veri çekme hatası:", error);
        showToast("Veriler yüklenirken hata oluştu.", false);
    }
}

function renderUI() {
    renderTable(filteredTickets);
    updateDashboardStats();
    renderCharts();
}

function renderTable(tickets) {
    const tbody = document.getElementById("ticketTableBody");
    tbody.innerHTML = "";

    if (tickets.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 20px;">Kayıt bulunamadı.</td></tr>`;
        return;
    }

    tickets.forEach(ticket => {
        const tr = document.createElement("tr");

        let badgeClass = "badge-low";
        let badgeIcon = "🟢";
        if (ticket.oncelik === "Orta") { badgeClass = "badge-medium"; badgeIcon = "🟡"; }
        if (ticket.oncelik === "Yüksek") { badgeClass = "badge-high"; badgeIcon = "🔴"; }

        const statusOptions = ["Beklemede", "İşlemde", "Çözüldü"].map(st => 
            `<option value="${st}" ${ticket.durum === st ? 'selected' : ''}>${st}</option>`
        ).join('');

        const btOptions = ["Atanmadı", "Ahmet Yılmaz", "Murat Can", "Ayşe Demir", "Mehmet Kaya"].map(bt => 
            `<option value="${bt}" ${ticket.btPersoneli === bt ? 'selected' : ''}>${bt}</option>`
        ).join('');

        const dateFormatted = new Date(ticket.createdAt).toLocaleDateString("tr-TR", {
            day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute:'2-digit'
        });

        tr.innerHTML = `
            <td>
                <span class="view-icon-btn" onclick="openDetailModal('${ticket.id}')" title="Detay Aç">👁️</span>
                <strong class="clickable-title" onclick="openDetailModal('${ticket.id}')">
                    ${escapeHtml(ticket.baslik)}
                </strong>
            </td>
            <td>${escapeHtml(ticket.personel)}</td>
            <td>${ticket.kategori}</td>
            <td><span class="priority-badge ${badgeClass}">${badgeIcon} ${ticket.oncelik}</span></td>
            <td>
                <select class="inline-select" onchange="updateTicketStatus('${ticket.id}', this.value)">
                    ${statusOptions}
                </select>
            </td>
            <td>
                <select class="inline-select" onchange="updateBtPersonel('${ticket.id}', this.value)">
                    ${btOptions}
                </select>
            </td>
            <td><small>${dateFormatted}</small></td>
            <td class="action-cell">
                <button class="btn-icon btn-edit" title="Düzenle" onclick="editTicket('${ticket.id}')">✏️</button>
                <button class="btn-icon btn-delete" title="Sil" onclick="deleteTicket('${ticket.id}')">🗑️</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function editTicket(id) {
    const ticket = allTickets.find(t => t.id === id);
    if (!ticket) return;

    document.getElementById("ticketId").value = ticket.id;
    document.getElementById("personel").value = ticket.personel;
    document.getElementById("baslik").value = ticket.baslik;
    document.getElementById("kategori").value = ticket.kategori;
    document.getElementById("oncelik").value = ticket.oncelik;
    document.getElementById("aciklama").value = ticket.aciklama;

    document.getElementById("formTitle").innerHTML = `<i class="fa-solid fa-pen-to-square"></i> Talebi Düzenle`;
    document.getElementById("btnSubmitForm").innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Güncelle`;
    document.getElementById("btnCancelEdit").style.display = "inline-block";

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetForm() {
    document.getElementById("ticketId").value = "";
    document.getElementById("ticketForm").reset();
    document.getElementById("formTitle").innerHTML = `<i class="fa-solid fa-plus-circle"></i> Yeni IT Talebi Oluştur`;
    document.getElementById("btnSubmitForm").innerHTML = `<i class="fa-solid fa-paper-plane"></i> Talebi Kaydet`;
    document.getElementById("btnCancelEdit").style.display = "none";
}

async function handleFormSubmit(e) {
    e.preventDefault();

    const id = document.getElementById("ticketId").value;
    const personel = document.getElementById("personel").value.trim();
    const baslik = document.getElementById("baslik").value.trim();
    const kategori = document.getElementById("kategori").value;
    const oncelik = document.getElementById("oncelik").value;
    const aciklama = document.getElementById("aciklama").value.trim();

    try {
        let ticketObj = new TicketObject();
        if (id) {
            ticketObj.id = id;
        }

        ticketObj.set("personel", personel);
        ticketObj.set("baslik", baslik);
        ticketObj.set("kategori", kategori);
        ticketObj.set("oncelik", oncelik);
        ticketObj.set("aciklama", aciklama);

        if (!id) {
            ticketObj.set("durum", "Beklemede");
            ticketObj.set("btPersoneli", "Atanmadı");
            ticketObj.set("cozumNotu", "");
        }

        await ticketObj.save();

        if (id) {
            showToast("Talep başarıyla güncellendi.", true);
            addActivityLog(`"<b>${baslik}</b>" başlıklı talep güncellendi.`);
        } else {
            showToast("Talep başarıyla oluşturuldu.", true);
            addActivityLog(`Yeni talep oluşturuldu: "<b>${baslik}</b>"`);
        }

        resetForm();
        fetchTickets();
    } catch (error) {
        console.error("Kaydetme Hatası:", error);
        showToast(id ? "Güncelleme başarısız." : "Talep oluşturulamadı.", false);
    }
}

async function deleteTicket(id) {
    const isConfirmed = confirm("Bu talebi silmek istediğinize emin misiniz?");
    if (!isConfirmed) return;

    try {
        const ticketObj = new TicketObject();
        ticketObj.id = id;
        await ticketObj.destroy();

        showToast("Talep başarıyla silindi.", true);
        addActivityLog("Bir talep silindi.");
        fetchTickets();
    } catch (error) {
        console.error("Silme Hatası:", error);
        showToast("Silme başarısız.", false);
    }
}

async function updateTicketStatus(id, newStatus) {
    try {
        const ticketObj = new TicketObject();
        ticketObj.id = id;
        ticketObj.set("durum", newStatus);
        await ticketObj.save();

        showToast(`Durum "${newStatus}" olarak güncellendi.`, true);
        addActivityLog(`Talep durumu "${newStatus}" yapıldı.`);
        fetchTickets();
    } catch (error) {
        showToast("Durum güncellenirken hata oluştu.", false);
    }
}

async function updateBtPersonel(id, newPerson) {
    try {
        const ticketObj = new TicketObject();
        ticketObj.id = id;
        ticketObj.set("btPersoneli", newPerson);
        await ticketObj.save();

        showToast(`BT Personeli "${newPerson}" atandı.`, true);
        addActivityLog(`Talep BT Personeli "${newPerson}" olarak güncellendi.`);
        fetchTickets();
    } catch (error) {
        showToast("BT Personeli atanırken hata oluştu.", false);
    }
}

function openDetailModal(id) {
    const ticket = allTickets.find(t => t.id === id);
    if (!ticket) return;

    currentEditingDetailId = id;

    document.getElementById("mdTalepNo").innerText = "#" + ticket.id;
    document.getElementById("mdPersonel").innerText = ticket.personel;
    document.getElementById("mdKategori").innerText = ticket.kategori;
    document.getElementById("mdOncelik").innerText = ticket.oncelik;
    document.getElementById("mdDurum").innerText = ticket.durum;
    document.getElementById("mdBtPersonel").innerText = ticket.btPersoneli;
    document.getElementById("mdAciklama").innerText = ticket.aciklama || "Açıklama girilmemiş.";
    document.getElementById("mdCozumNotuInput").value = ticket.cozumNotu || "";

    const createDate = new Date(ticket.createdAt).toLocaleString("tr-TR");
    document.getElementById("mdCreatedAt").innerText = createDate;

    document.getElementById("detailModal").style.display = "block";
}

async function saveCozumNotu() {
    if (!currentEditingDetailId) return;

    const cozumNotu = document.getElementById("mdCozumNotuInput").value.trim();

    try {
        const ticketObj = new TicketObject();
        ticketObj.id = currentEditingDetailId;
        ticketObj.set("cozumNotu", cozumNotu);
        await ticketObj.save();

        showToast("Çözüm notu kaydedildi.", true);
        addActivityLog("Çözüm notu güncellendi.");
        closeModal('detailModal');
        fetchTickets();
    } catch (error) {
        showToast("Çözüm notu kaydedilemedi.", false);
    }
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = "none";
}

function applyFilters() {
    const searchVal = document.getElementById("filterSearch").value.toLowerCase();
    const durumVal = document.getElementById("filterDurum").value;
    const oncelikVal = document.getElementById("filterOncelik").value;
    const btVal = document.getElementById("filterBtPersonel").value;

    filteredTickets = allTickets.filter(ticket => {
        const matchesSearch = ticket.baslik.toLowerCase().includes(searchVal) || 
                              ticket.aciklama.toLowerCase().includes(searchVal) ||
                              ticket.personel.toLowerCase().includes(searchVal);
        const matchesDurum = !durumVal || ticket.durum === durumVal;
        const matchesOncelik = !oncelikVal || ticket.oncelik === oncelikVal;
        const matchesBt = !btVal || ticket.btPersoneli === btVal;

        return matchesSearch && matchesDurum && matchesOncelik && matchesBt;
    });

    renderTable(filteredTickets);
}

function resetFilters() {
    document.getElementById("filterSearch").value = "";
    document.getElementById("filterDurum").value = "";
    document.getElementById("filterOncelik").value = "";
    document.getElementById("filterBtPersonel").value = "";
    filteredTickets = [...allTickets];
    renderTable(filteredTickets);
}

/* YENİLENMİŞ KPI HESAPLAMA SİSTEMİ */
function updateDashboardStats() {
    const total = allTickets.length;
    const bekleyen = allTickets.filter(t => t.durum === "Beklemede").length;
    const islemde = allTickets.filter(t => t.durum === "İşlemde").length;
    const cozulen = allTickets.filter(t => t.durum === "Çözüldü").length;

    const elTotal = document.getElementById("statTotal");
    const elBekleyen = document.getElementById("statBekleyen");
    const elIslemde = document.getElementById("statIslemde");
    const elCozulen = document.getElementById("statCozulen");

    if (elTotal) elTotal.innerText = total;
    if (elBekleyen) elBekleyen.innerText = bekleyen;
    if (elIslemde) elIslemde.innerText = islemde;
    if (elCozulen) elCozulen.innerText = cozulen;
}

function renderCharts() {
    const categories = ["Donanım", "Ağ", "Yazılım", "Güvenlik"];
    const categoryCounts = categories.map(cat => allTickets.filter(t => t.kategori === cat).length);

    const ctxCat = document.getElementById('categoryChart').getContext('2d');
    if (categoryChartInstance) categoryChartInstance.destroy();

    categoryChartInstance = new Chart(ctxCat, {
        type: 'doughnut',
        data: {
            labels: ['🖨️ Donanım', '🌐 Ağ', '💻 Yazılım', '🔐 Güvenlik'],
            datasets: [{
                data: categoryCounts,
                backgroundColor: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444']
            }]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });

    const last7Days = [];
    const dailyCounts = [];
    
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });
        last7Days.push(dateStr);

        const count = allTickets.filter(t => {
            const ticketDate = new Date(t.createdAt).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });
            return ticketDate === dateStr;
        }).length;
        
        dailyCounts.push(count);
    }

    const ctxDaily = document.getElementById('dailyChart').getContext('2d');
    if (dailyChartInstance) dailyChartInstance.destroy();

    dailyChartInstance = new Chart(ctxDaily, {
        type: 'line',
        data: {
            labels: last7Days,
            datasets: [{
                label: 'Oluşturulan Talep Sayısı',
                data: dailyCounts,
                borderColor: '#06b6d4',
                backgroundColor: 'rgba(6, 182, 212, 0.1)',
                fill: true,
                tension: 0.3
            }]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });
}

function addActivityLog(actionText) {
    const list = document.getElementById("activityLogList");
    const timeStr = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    
    const li = document.createElement("li");
    li.innerHTML = `<span class="time-stamp">${timeStr}</span> - ${actionText}`;
    
    list.prepend(li);

    if (list.children.length > 5) {
        list.removeChild(list.lastChild);
    }
}

function exportToPDF() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    doc.text("TechFix IT Helpdesk - Talep Listesi", 14, 15);
    
    const tableData = filteredTickets.map(t => [
        t.baslik, t.personel, t.kategori, t.oncelik, t.durum, t.btPersoneli
    ]);

    doc.autoTable({
        head: [['Başlık', 'Personel', 'Kategori', 'Öncelik', 'Durum', 'BT Personeli']],
        body: tableData,
        startY: 20
    });

    doc.save("IT_Talepleri_Raporu.pdf");
}

function exportToExcel() {
    const data = filteredTickets.map(t => ({
        "Başlık": t.baslik,
        "Personel": t.personel,
        "Kategori": t.kategori,
        "Öncelik": t.oncelik,
        "Durum": t.durum,
        "BT Personeli": t.btPersoneli,
        "Açıklama": t.aciklama,
        "Çözüm Notu": t.cozumNotu,
        "Oluşturulma Tarihi": new Date(t.createdAt).toLocaleString("tr-TR")
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Talepler");
    XLSX.writeFile(workbook, "IT_Talepleri.xlsx");
}

function escapeHtml(text) {
    if (!text) return "";
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}