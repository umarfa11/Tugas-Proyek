import React, { useState, useEffect } from 'react';
import { Users, Plus, Trash2, AlertTriangle, ShieldCheck, User, Pencil, Lock, Unlock, Power, Clock, Save } from 'lucide-react';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import api from '../services/api';
import useAuthStore from '../store/authStore';

const KelolaUser = () => {
  const { user: currentUser } = useAuthStore();
  const [userList, setUserList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingUser, setDeletingUser] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState(null);
  const [isTogglingAll, setIsTogglingAll] = useState(false);
  const [statusNotice, setStatusNotice] = useState(null);
  const [jadwal, setJadwal] = useState({
    autoJadwal: false,
    jamBuka: '08:00',
    jamTutup: '21:00',
    isWithinHours: true
  });
  const [isSavingJadwal, setIsSavingJadwal] = useState(false);

  // Form states
  const [formData, setFormData] = useState({ nama: '', username: '', password: '', role: 'kasir' });
  const [formError, setFormError] = useState('');

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/auth/users');
      setUserList(res.data);
    } catch (err) {
      console.error('Error fetching users:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchJadwal = async () => {
    try {
      const res = await api.get('/auth/jadwal');
      setJadwal(res.data);
    } catch (err) {
      console.error('Error fetching jadwal:', err);
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchJadwal();
  }, []);

  const handleToggleAutoJadwal = async () => {
    const nextAuto = !jadwal.autoJadwal;
    setIsSavingJadwal(true);
    try {
      const res = await api.put('/auth/jadwal', {
        autoJadwal: nextAuto,
        jamBuka: jadwal.jamBuka,
        jamTutup: jadwal.jamTutup
      });
      setJadwal(res.data);
      showNotice(nextAuto ? 'success' : 'warning', res.data.message);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Gagal mengubah jadwal otomatis');
    } finally {
      setIsSavingJadwal(false);
    }
  };

  const handleSaveJadwal = async (e) => {
    e.preventDefault();
    setIsSavingJadwal(true);
    try {
      const res = await api.put('/auth/jadwal', {
        autoJadwal: jadwal.autoJadwal,
        jamBuka: jadwal.jamBuka,
        jamTutup: jadwal.jamTutup
      });
      setJadwal(res.data);
      showNotice('success', `Jam operasional disimpan (${res.data.jamBuka} - ${res.data.jamTutup} WIB)`);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Gagal menyimpan jam operasional');
    } finally {
      setIsSavingJadwal(false);
    }
  };

  const handleAdd = () => {
    setEditingUser(null);
    setFormData({ nama: '', username: '', password: '', role: 'kasir' });
    setFormError('');
    setIsFormOpen(true);
  };

  const handleEdit = (userData) => {
    setEditingUser(userData);
    setFormData({ 
      nama: userData.nama, 
      username: userData.username, 
      password: '', // Leave blank unless they want to change
      role: userData.role 
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const handleDeleteConfirm = (userData) => {
    setDeletingUser(userData);
    setIsDeleteOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const cleanNama = formData.nama.trim();
    const cleanUsername = formData.username.trim().replace(/^@+/, '');
    const cleanPassword = formData.password.trim();

    if (!cleanNama || !cleanUsername || (!editingUser && !cleanPassword)) {
      setFormError('Field Nama, Username, dan Password wajib diisi');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        nama: cleanNama,
        username: cleanUsername,
        role: formData.role,
        ...(cleanPassword ? { password: cleanPassword } : {})
      };

      if (editingUser) {
        await api.put(`/auth/users/${editingUser.id}`, payload);
      } else {
        await api.post('/auth/register', payload);
      }
      setIsFormOpen(false);
      fetchUsers();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Gagal menyimpan data akun');
    } finally {
      setIsSaving(false);
    }
  };

  const showNotice = (type, message) => {
    setStatusNotice({ type, message });
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const handleToggleUserStatus = async (usr) => {
    const nextActive = !usr.isActive;
    if (!nextActive) {
      const confirmed = window.confirm(
        `Tutup akses kasir "${usr.nama}" (@${usr.username})? Jika kasir masih login / lupa logout, sesi akan langsung dikeluarkan otomatis.`
      );
      if (!confirmed) return;
    }

    setTogglingUserId(usr.id);
    try {
      const res = await api.patch(`/auth/users/${usr.id}/status`, { isActive: nextActive });
      setUserList((prev) =>
        prev.map((item) => (item.id === usr.id ? { ...item, isActive: res.data.user.isActive } : item))
      );
      showNotice(nextActive ? 'success' : 'warning', res.data.message);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Gagal mengubah status akses kasir');
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleToggleAllKasir = async (nextActive) => {
    if (!nextActive) {
      const confirmed = window.confirm(
        'Tutup akses SEMUA kasir sekarang? Seluruh kasir yang masih login (termasuk yang lupa logout) akan langsung dikeluarkan otomatis.'
      );
      if (!confirmed) return;
    }

    setIsTogglingAll(true);
    try {
      const res = await api.patch('/auth/kasir/status-all', { isActive: nextActive });
      setUserList((prev) =>
        prev.map((item) => (item.role === 'kasir' ? { ...item, isActive: nextActive } : item))
      );
      showNotice(nextActive ? 'success' : 'warning', res.data.message);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Gagal mengubah status seluruh kasir');
    } finally {
      setIsTogglingAll(false);
    }
  };

  const kasirUsers = userList.filter((u) => u.role === 'kasir');
  const activeKasirCount = kasirUsers.filter((u) => u.isActive !== false).length;
  const closedKasirCount = kasirUsers.length - activeKasirCount;

  const handleDelete = async () => {
    setIsSaving(true);
    try {
      await api.delete(`/auth/users/${deletingUser.id}`);
      setIsDeleteOpen(false);
      fetchUsers();
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || 'Gagal menghapus akun');
    } finally {
      setIsSaving(false);
    }
  };

  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric'
    });
  };

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-extrabold text-dark tracking-tight">Kelola Akun</h1>
          <p className="text-gray-400 text-sm mt-1">Buat, kelola, atau buka/tutup akses login untuk Kasir & Admin</p>
        </div>
        <Button 
          icon={Plus} 
          onClick={handleAdd}
          className="bg-gradient-to-r from-primary to-rose-500 text-white shadow-md shadow-primary/30 border-transparent hover:shadow-xl hover:shadow-primary/40 hover:-translate-y-0.5 transition-all py-3 px-6 rounded-xl"
        >
          Buat Akun Baru
        </Button>
      </div>

      {/* Kontrol Global Buka/Tutup Akses Kasir (Jika Lupa Logout) */}
      {!isLoading && kasirUsers.length > 0 && (
        <div className="mb-6 bg-white rounded-2xl border border-gray-100 p-4 sm:p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              activeKasirCount > 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
            }`}>
              <Power size={22} />
            </div>
            <div>
              <h2 className="font-bold text-dark text-sm sm:text-base">
                Kontrol Buka / Tutup Akses Kasir
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                <span className="font-bold text-emerald-600">{activeKasirCount} Buka</span>
                {' · '}
                <span className="font-bold text-rose-600">{closedKasirCount} Tutup</span>
                {' — Tutup akses untuk mengeluarkan kasir yang lupa logout secara otomatis.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="outline"
              size="sm"
              icon={Unlock}
              isLoading={isTogglingAll}
              disabled={activeKasirCount === kasirUsers.length}
              onClick={() => handleToggleAllKasir(true)}
              className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300"
            >
              Buka Semua Kasir
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={Lock}
              isLoading={isTogglingAll}
              disabled={activeKasirCount === 0}
              onClick={() => handleToggleAllKasir(false)}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              Tutup Semua Kasir
            </Button>
          </div>
        </div>
      )}

      {/* Pengaturan Jam Buka & Tutup Otomatis */}
      <form
        onSubmit={handleSaveJadwal}
        className="mb-6 bg-white rounded-2xl border border-gray-100 p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="flex items-start sm:items-center gap-3.5">
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
            jadwal.autoJadwal
              ? jadwal.isWithinHours
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
              : 'bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-400'
          }`}>
            <Clock size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-bold text-dark text-sm sm:text-base">
                Jadwal Buka / Tutup Toko Otomatis
              </h2>
              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wide ${
                jadwal.autoJadwal
                  ? jadwal.isWithinHours
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                    : 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                  : 'bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400'
              }`}>
                {jadwal.autoJadwal
                  ? jadwal.isWithinHours ? 'Aktif • Sedang Buka' : 'Aktif • Sedang Tutup'
                  : 'Nonaktif (Manual)'}
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Akses kasir otomatis dibuka &amp; ditutup sesuai jam operasional toko (WIB).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-gray-500">Buka</label>
            <input
              type="time"
              value={jadwal.jamBuka}
              onChange={(e) => setJadwal({ ...jadwal, jamBuka: e.target.value })}
              className="px-2.5 py-1.5 rounded-xl border border-gray-200 text-xs font-bold bg-gray-50 text-dark focus:outline-none focus:border-primary"
              required
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-gray-500">Tutup</label>
            <input
              type="time"
              value={jadwal.jamTutup}
              onChange={(e) => setJadwal({ ...jadwal, jamTutup: e.target.value })}
              className="px-2.5 py-1.5 rounded-xl border border-gray-200 text-xs font-bold bg-gray-50 text-dark focus:outline-none focus:border-primary"
              required
            />
          </div>

          <Button
            type="submit"
            variant="outline"
            size="sm"
            icon={Save}
            isLoading={isSavingJadwal}
            className="text-xs"
          >
            Simpan Jam
          </Button>

          <button
            type="button"
            disabled={isSavingJadwal}
            onClick={handleToggleAutoJadwal}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
              jadwal.autoJadwal ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-gray-300 dark:bg-slate-600 hover:bg-gray-400'
            }`}
            title={jadwal.autoJadwal ? 'Matikan jadwal otomatis' : 'Aktifkan jadwal otomatis'}
          >
            <span
              aria-hidden="true"
              style={{ backgroundColor: '#ffffff' }}
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow ring-0 transition duration-200 ease-in-out ${
                jadwal.autoJadwal ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </form>

      {/* Status Notice */}
      {statusNotice && (
        <div className={`mb-6 p-3.5 rounded-xl border text-xs sm:text-sm font-semibold animate-fade-in ${
          statusNotice.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
            : statusNotice.type === 'warning'
            ? 'bg-amber-50 border-amber-200 text-amber-800'
            : 'bg-red-50 border-red-200 text-red-700'
        }`}>
          {statusNotice.message}
        </div>
      )}

      {/* List (Redesigned to Modern Grid) */}
      {isLoading ? (
        <div className="flex items-center justify-center h-48 bg-white/50 rounded-2xl border border-gray-100 shadow-sm">
          <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
        </div>
      ) : userList.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-48 text-gray-300 bg-white/50 rounded-2xl border border-dashed border-gray-200 p-8 shadow-sm">
          <Users size={48} className="mb-2 text-gray-300" />
          <p className="font-semibold text-gray-400">Belum ada akun terdaftar</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {userList.map((usr) => (
            <div 
              key={usr.id} 
              className="relative bg-gradient-to-br from-white to-gray-50/50 dark:from-[#111827] dark:to-[#1e293b] rounded-2xl border border-gray-100 p-5 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between"
            >
              <div className="flex justify-between items-start gap-2">
                {/* User Avatar & Info */}
                <div className="flex items-center gap-4 min-w-0">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-inner shrink-0 ${
                    usr.role === 'super_admin' 
                      ? 'bg-gradient-to-br from-primary/20 to-primary/5 text-primary' 
                      : usr.isActive === false
                        ? 'bg-gray-100 text-gray-400'
                        : 'bg-gradient-to-br from-secondary/20 to-secondary/5 text-secondary'
                  }`}>
                    {usr.role === 'super_admin' ? <ShieldCheck size={24} /> : <User size={24} />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-dark flex items-center gap-2 text-base truncate">
                      <span className="truncate">{usr.nama}</span>
                      {currentUser?.id === usr.id && (
                        <span className="text-[10px] px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full font-semibold shrink-0">Anda</span>
                      )}
                    </h3>
                    <p className="text-xs text-gray-400 mt-0.5 truncate">@{usr.username}</p>
                  </div>
                </div>

                {/* Toggle Buka/Tutup untuk akun Kasir */}
                {usr.role === 'kasir' && (
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={togglingUserId === usr.id}
                      onClick={() => handleToggleUserStatus(usr)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
                        usr.isActive !== false ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-gray-300 hover:bg-gray-400'
                      }`}
                      title={usr.isActive !== false ? 'Tutup akses kasir ini (paksa logout)' : 'Buka akses kasir ini'}
                    >
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: '#ffffff' }}
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow ring-0 transition duration-200 ease-in-out ${
                          usr.isActive !== false ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                    <span className={`text-[10px] font-bold ${
                      usr.isActive !== false ? 'text-emerald-600' : 'text-rose-500'
                    }`}>
                      {usr.isActive !== false ? 'Buka' : 'Tutup'}
                    </span>
                  </div>
                )}
              </div>

              {/* Bottom Card Area */}
              <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between">
                <span className={`text-[10px] font-extrabold px-3 py-1 rounded-full uppercase tracking-wider ${
                  usr.role === 'super_admin' 
                    ? 'bg-primary/10 text-primary border border-primary/20' 
                    : 'bg-secondary/10 text-secondary border border-secondary/20'
                }`}>
                  {usr.role.replace('_', ' ')}
                </span>

                <div className="flex items-center gap-3">
                  <span className="text-[10px] text-gray-400 font-medium">
                    Dibuat: {formatDate(usr.createdAt)}
                  </span>
                  <button
                    onClick={() => handleEdit(usr)}
                    className="p-2 rounded-xl transition-all text-gray-400 hover:text-secondary hover:bg-secondary/10"
                    title="Edit Akun"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    onClick={() => handleDeleteConfirm(usr)}
                    disabled={currentUser?.id === usr.id}
                    className={`p-2 rounded-xl transition-all ${
                      currentUser?.id === usr.id 
                        ? 'text-gray-200 cursor-not-allowed opacity-30'
                        : 'text-gray-400 hover:text-primary hover:bg-primary/10'
                    }`}
                    title="Hapus Akun"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit User Modal */}
      <Modal isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} title={editingUser ? "Edit Akun" : "Buat Akun Baru"} size="sm">
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-100 text-red-600 text-sm">
              {formError}
            </div>
          )}
          
          <Input
            label="Nama Lengkap"
            icon={User}
            placeholder="Contoh: Budi Santoso"
            value={formData.nama}
            onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
          />
          
          <Input
            label="Username"
            placeholder="Username untuk login (tanpa spasi)"
            value={formData.username}
            onChange={(e) => setFormData({ ...formData, username: e.target.value })}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          
          <Input
            label="Password"
            type="password"
            placeholder={editingUser ? "Kosongkan jika tidak diubah" : "Minimal 6 karakter"}
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
          />

          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">Pilih Role Akses</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, role: 'kasir' })}
                className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all ${
                  formData.role === 'kasir'
                    ? 'border-secondary bg-secondary/5 text-secondary shadow-sm'
                    : 'border-gray-100 text-gray-400 hover:border-gray-200 hover:bg-gray-50'
                }`}
              >
                <User size={22} />
                <span className="font-bold text-sm">Kasir</span>
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, role: 'super_admin' })}
                className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all ${
                  formData.role === 'super_admin'
                    ? 'border-primary bg-primary/5 text-primary shadow-sm'
                    : 'border-gray-100 text-gray-400 hover:border-gray-200 hover:bg-gray-50'
                }`}
              >
                <ShieldCheck size={22} />
                <span className="font-bold text-sm">Super Admin</span>
              </button>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => setIsFormOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" className="flex-1 bg-gradient-to-r from-primary to-rose-500 border-transparent text-white" isLoading={isSaving}>
              {editingUser ? "Simpan" : "Buat Akun"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal isOpen={isDeleteOpen} onClose={() => setIsDeleteOpen(false)} title="Hapus Akun" size="sm">
        <div className="text-center py-2">
          <div className="mx-auto w-14 h-14 rounded-full bg-red-50 flex items-center justify-center mb-4">
            <AlertTriangle size={28} className="text-primary" />
          </div>
          <p className="text-dark font-medium mb-1">Hapus akun secara permanen?</p>
          <p className="text-gray-400 text-sm mb-6">
            Akun <span className="font-semibold text-dark">@{deletingUser?.username}</span> tidak akan bisa login lagi ke sistem.
          </p>
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setIsDeleteOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" className="flex-1 bg-gradient-to-r from-primary to-rose-500 border-transparent text-white" isLoading={isSaving} onClick={handleDelete}>
              Ya, Hapus
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default KelolaUser;
