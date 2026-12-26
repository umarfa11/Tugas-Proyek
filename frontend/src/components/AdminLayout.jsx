import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import ThemeToggle from './ThemeToggle';
import { WifiOff, Download, CheckCircle2, ChefHat, BellRing, X } from 'lucide-react';
import { usePWAStatus } from '../services/pwaService';
import useAuthStore from '../store/authStore';
import api from '../services/api';
import { playNotificationBeep } from '../utils/notificationSound';

const AdminLayout = ({ children }) => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();
  const { isOnline, isInstallable, installPWA } = usePWAStatus();
  const [showOnlineToast, setShowOnlineToast] = useState(false);
  const [prevOnlineState, setPrevOnlineState] = useState(isOnline);
  const [newOrderToast, setNewOrderToast] = useState(null);
  const knownOrderIdsRef = useRef(null);

  useEffect(() => {
    if (!prevOnlineState && isOnline) {
      setShowOnlineToast(true);
      const timer = setTimeout(() => setShowOnlineToast(false), 4000);
      return () => clearTimeout(timer);
    }
    setPrevOnlineState(isOnline);
  }, [isOnline]);

  // Pantau status buka/tutup akses kasir secara berkala agar kasir yang lupa logout otomatis keluar
  useEffect(() => {
    if (!isAuthenticated || user?.role !== 'kasir') return;

    const checkSessionStatus = () => {
      if (!navigator.onLine) return;
      api.get('/auth/me').catch(() => {
        // Error 401 KASIR_CLOSED otomatis ditangani oleh interceptor api.js
      });
    };

    checkSessionStatus();
    const interval = setInterval(checkSessionStatus, 15000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') checkSessionStatus();
    };

    window.addEventListener('focus', checkSessionStatus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', checkSessionStatus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isAuthenticated, user?.role]);

  // Pantau antrean baru secara global di seluruh halaman kasir/admin (bukan hanya di Monitor Antrian)
  useEffect(() => {
    if (!isAuthenticated) return;

    let toastTimer = null;
    const checkIncomingOrders = async () => {
      if (!navigator.onLine || document.visibilityState !== 'visible') return;
      try {
        const res = await api.get('/pesanan/antrian');
        const list = Array.isArray(res.data) ? res.data : [];

        if (knownOrderIdsRef.current !== null) {
          const newOrders = list.filter((order) => !knownOrderIdsRef.current.has(order.id));
          if (newOrders.length > 0) {
            const soundOn = localStorage.getItem('bakso_antrian_sound') !== 'false';
            if (soundOn) {
              playNotificationBeep();
            }
            const latest = newOrders[newOrders.length - 1];
            setNewOrderToast({
              count: newOrders.length,
              nomorAntrian: latest.nomorAntrian,
              namaPembeli: latest.namaPembeli,
              tipePesanan: latest.tipePesanan
            });
            if (toastTimer) clearTimeout(toastTimer);
            toastTimer = setTimeout(() => setNewOrderToast(null), 8000);
          }
        }
        knownOrderIdsRef.current = new Set(list.map((order) => order.id));
      } catch {
        // Abaikan error polling sementara
      }
    };

    checkIncomingOrders();
    const interval = setInterval(checkIncomingOrders, 10000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') checkIncomingOrders();
    };
    window.addEventListener('focus', checkIncomingOrders);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      if (toastTimer) clearTimeout(toastTimer);
      window.removeEventListener('focus', checkIncomingOrders);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isAuthenticated]);

  return (
    <div className="min-h-screen bg-light">
      {/* Offline Alert Banner */}
      {!isOnline && (
        <div className="bg-amber-500 text-white px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 sticky top-0 z-50 shadow-md animate-pulse">
          <WifiOff size={16} className="shrink-0" />
          <span>Anda sedang dalam <strong>Mode Offline</strong>. Menampilkan data cache lokal yang aman.</span>
        </div>
      )}

      {/* Online Restored Toast */}
      {showOnlineToast && (
        <div className="bg-emerald-600 text-white px-4 py-2.5 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 sticky top-0 z-50 shadow-md">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>Koneksi internet kembali normal. Data tersinkronisasi otomatis.</span>
        </div>
      )}

      {/* Global Incoming Order Toast */}
      {newOrderToast && (
        <div className="fixed top-4 right-4 z-50 max-w-sm w-[calc(100%-2rem)] bg-white dark:bg-slate-800 border-2 border-primary shadow-2xl rounded-2xl p-3.5 flex items-start gap-3 animate-fade-in">
          <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
            <BellRing size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-black text-dark">
              {newOrderToast.count > 1
                ? `${newOrderToast.count} Pesanan Baru Masuk!`
                : `Pesanan Baru #${newOrderToast.nomorAntrian} Masuk!`}
            </p>
            <p className="text-[11px] text-gray-500 truncate mt-0.5">
              {newOrderToast.namaPembeli} • {newOrderToast.tipePesanan === 'online' ? 'Order Online' : 'Kasir POS'}
            </p>
            <button
              type="button"
              onClick={() => {
                setNewOrderToast(null);
                navigate('/admin/antrian');
              }}
              className="mt-2 inline-flex items-center px-2.5 py-1 rounded-lg bg-primary text-white text-[11px] font-bold hover:bg-primary/90 transition-colors cursor-pointer"
            >
              Lihat Antrian
            </button>
          </div>
          <button
            type="button"
            onClick={() => setNewOrderToast(null)}
            className="text-gray-400 hover:text-dark p-1 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Mobile Topbar */}
      <div className="lg:hidden bg-white border-b border-gray-100 px-4 py-3 flex items-center justify-between sticky top-0 z-20 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
            <ChefHat size={18} />
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-dark text-sm tracking-tight leading-tight">BAKSOKU</h1>
            <p className="text-[11px] text-primary font-semibold truncate">
              Halo, {user?.role === 'super_admin' ? 'Super Admin' : (user?.nama || 'Kasir')} 👋
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle variant="compact" />
          {/* PWA Install Button Mobile */}
          {isInstallable && (
            <button
              onClick={installPWA}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white rounded-xl text-xs font-semibold shadow-sm hover:bg-primary/90 transition-all cursor-pointer"
            >
              <Download size={13} />
              <span>Install</span>
            </button>
          )}
        </div>
      </div>

      <Sidebar />
      
      <main className="lg:ml-64 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 transition-all duration-300">
        {children}
      </main>
    </div>
  );
};

export default AdminLayout;
