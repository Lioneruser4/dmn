# DOMINO 101 — Render WebSocket Server

MongoDB kaldırılmıştır; tüm oyuncu profilleri, ELO puanları, liderlik tablosu, maç geçmişi, banlar, şikayetler, hata bildirimleri ve duyurular artık **Firebase (Auth + Firestore)** üzerinde tutulur.

Bu klasör sadece gerçek zamanlı **2P / 4P eşleştirme, özel odalar, oyun senkronizasyonu, emote ve WebRTC sesli sohbet sinyallemesi** içindir.

## Render.com Deploy Adımları
1. Render'da yeni bir **Web Service** oluşturun ve bu GitHub reposunu bağlayın.
2. **Root Directory**: `render-server`
3. **Build Command**: `npm install`
4. **Start Command**: `npm start`
5. Deploy tamamlandığında Render'ın verdiği URL'i (örnek: `https://domino-101-server.onrender.com`) kopyalayın.
6. Uygulamada **Admin Panel → Render URL** sekmesine yapıştırıp kaydedin (veya `.env` içine `VITE_SERVER_URL=` olarak ekleyin).
