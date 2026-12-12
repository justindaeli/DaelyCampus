import type {
  Account,
  AttendanceRecord,
  Course,
  FocusSession,
  Habit,
  HabitLog,
  NoteItem,
  NotifRule,
  TaskItem,
  Transaction,
  UserSettings,
} from '@/types';
import { addDaysISO, nowISO, toLocalDateISO } from './format';
import { DEFAULT_NOTIF_RULES } from './notifParser';

export interface SeedDataset {
  courses: Course[];
  attendance: AttendanceRecord[];
  tasks: TaskItem[];
  accounts: Account[];
  transactions: Transaction[];
  notifRules: NotifRule[];
  habits: Habit[];
  habitLogs: HabitLog[];
  focusSessions: FocusSession[];
  notes: NoteItem[];
  settings: UserSettings;
}

export function createFreshData(): SeedDataset {
  const now = nowISO();
  const accounts: Account[] = [
    { id: 'acc_seabank', name: 'SeaBank', type: 'bank', balance: 0, color: '#F97316', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_gopay', name: 'GoPay', type: 'ewallet', balance: 0, color: '#10B981', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_dana', name: 'DANA', type: 'ewallet', balance: 0, color: '#0EA5E9', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_ovo', name: 'OVO', type: 'ewallet', balance: 0, color: '#8B5CF6', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_shopeepay', name: 'ShopeePay', type: 'ewallet', balance: 0, color: '#EF4444', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_banklain', name: 'Bank Lain', type: 'bank', balance: 0, color: '#64748B', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_tunai', name: 'Tunai', type: 'cash', balance: 0, color: '#22C55E', archived: false, updatedAt: now, deletedAt: null },
  ];

  const settings: UserSettings = {
    id: 'default_settings',
    name: 'Mahasiswa',
    major: 'Belum diisi',
    semester: 1,
    monthlyBudget: 1500000,
    theme: 'dark',
    autoApproveNotif: false,
    lastWalletId: 'acc_gopay',
    classReminderMinutes: 15,
    updatedAt: now,
  };

  return {
    courses: [],
    attendance: [],
    tasks: [],
    accounts,
    transactions: [],
    notifRules: DEFAULT_NOTIF_RULES,
    habits: [],
    habitLogs: [],
    focusSessions: [],
    notes: [],
    settings,
  };
}

export function createSeedData(): SeedDataset {
  const today = toLocalDateISO();
  const now = nowISO();
  const jsDay = new Date().getDay();
  const todayCourseDay = (jsDay >= 1 && jsDay <= 6 ? jsDay : 1) as 1 | 2 | 3 | 4 | 5 | 6;
  const nextCourseDay = ((todayCourseDay % 6) + 1) as 1 | 2 | 3 | 4 | 5 | 6;
  const thirdCourseDay = (((todayCourseDay + 1) % 6) + 1) as 1 | 2 | 3 | 4 | 5 | 6;

  const courses: Course[] = [
    {
      id: 'crs_bd',
      name: 'Basis Data',
      code: 'IF210',
      day: todayCourseDay,
      startTime: '08:00',
      endTime: '10:30',
      room: 'Ruang Kuliah A',
      lecturer: 'Dosen Contoh 1',
      sks: 3,
      color: '#10B981',
      maxAbsence: 3,
      reminderEnabled: true,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'crs_rpl',
      name: 'Rekayasa Perangkat Lunak',
      code: 'IF220',
      day: todayCourseDay,
      startTime: '13:30',
      endTime: '16:00',
      room: 'Ruang Kuliah B',
      lecturer: 'Dosen Contoh 2',
      sks: 3,
      color: '#38BDF8',
      maxAbsence: 3,
      reminderEnabled: true,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'crs_jarkom',
      name: 'Jaringan Komputer',
      code: 'IF230',
      day: nextCourseDay,
      startTime: '09:30',
      endTime: '12:00',
      room: 'Ruang Kuliah C',
      lecturer: 'Dosen Contoh 3',
      sks: 3,
      color: '#F59E0B',
      maxAbsence: 3,
      reminderEnabled: true,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'crs_ml',
      name: 'Pembelajaran Mesin',
      code: 'IF240',
      day: thirdCourseDay,
      startTime: '10:00',
      endTime: '12:30',
      room: 'Ruang Kuliah D',
      lecturer: 'Dosen Contoh 4',
      sks: 3,
      color: '#A78BFA',
      maxAbsence: 3,
      reminderEnabled: true,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'crs_so',
      name: 'Sistem Operasi',
      code: 'IF250',
      day: 5,
      startTime: '13:00',
      endTime: '15:30',
      room: 'Ruang Kuliah E',
      lecturer: 'Dosen Contoh 5',
      sks: 3,
      color: '#F43F5E',
      maxAbsence: 3,
      reminderEnabled: false,
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const attendance: AttendanceRecord[] = [
    {
      id: 'att_1',
      courseId: 'crs_bd',
      date: addDaysISO(today, -14),
      status: 'Hadir',
      note: 'Query optimization & B-Tree index',
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'att_2',
      courseId: 'crs_bd',
      date: addDaysISO(today, -7),
      status: 'Hadir',
      note: 'Praktikum transaksi ACID',
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'att_3',
      courseId: 'crs_rpl',
      date: addDaysISO(today, -14),
      status: 'Izin',
      note: 'Contoh catatan kehadiran',
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'att_4',
      courseId: 'crs_rpl',
      date: addDaysISO(today, -7),
      status: 'Sakit',
      note: 'Contoh catatan kehadiran',
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'att_5',
      courseId: 'crs_jarkom',
      date: addDaysISO(today, -6),
      status: 'Hadir',
      note: 'Konfigurasi subnetting & VLAN',
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const tasks: TaskItem[] = [
    {
      id: 'tsk_1',
      title: 'Laporan Praktikum Basis Data',
      description: 'Bandingkan performa query sebelum dan sesudah menggunakan indeks.',
      courseId: 'crs_bd',
      category: 'Kuliah',
      type: 'Praktikum',
      priority: 'Tinggi',
      status: 'Dikerjakan',
      dueDate: today,
      dueTime: '23:59',
      pinnedToday: true,
      subtasks: [
        { id: 'st_1', title: 'Siapkan dataset contoh', done: true },
        { id: 'st_2', title: 'Catat hasil pengujian', done: true },
        { id: 'st_3', title: 'Tulis kesimpulan', done: false },
      ],
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'tsk_2',
      title: 'Revisi Diagram Proyek',
      description: 'Perbarui diagram sesuai masukan pengajar.',
      courseId: 'crs_rpl',
      category: 'Kuliah',
      type: 'Tugas',
      priority: 'Tinggi',
      status: 'Todo',
      dueDate: addDaysISO(today, 1),
      dueTime: '17:00',
      pinnedToday: true,
      subtasks: [
        { id: 'st_4', title: 'Rapikan diagram', done: false },
        { id: 'st_5', title: 'Perbarui dokumen proyek', done: false },
      ],
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'tsk_3',
      title: 'Belajar Materi Jaringan',
      description: 'Pelajari materi untuk persiapan kuis.',
      courseId: 'crs_jarkom',
      category: 'Kuliah',
      type: 'Kuis',
      priority: 'Sedang',
      status: 'Todo',
      dueDate: addDaysISO(today, 2),
      dueTime: '09:30',
      pinnedToday: true,
      subtasks: [],
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'tsk_4',
      title: 'Rencana Kegiatan Organisasi',
      description: 'Finalisasi rencana dan kebutuhan kegiatan.',
      courseId: null,
      category: 'Organisasi/UKM',
      type: 'Laporan',
      priority: 'Sedang',
      status: 'Dikerjakan',
      dueDate: addDaysISO(today, 4),
      dueTime: '20:00',
      pinnedToday: false,
      subtasks: [
        { id: 'st_6', title: 'Periksa anggaran kegiatan', done: true },
        { id: 'st_7', title: 'Kirim draf untuk ditinjau', done: false },
      ],
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'tsk_5',
      title: 'Eksperimen Klasifikasi Data',
      description: 'Evaluasi hasil model pada dataset contoh.',
      courseId: 'crs_ml',
      category: 'Kuliah',
      type: 'Praktikum',
      priority: 'Rendah',
      status: 'Selesai',
      dueDate: addDaysISO(today, -1),
      dueTime: '21:00',
      pinnedToday: false,
      subtasks: [],
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const accounts: Account[] = [
    { id: 'acc_seabank', name: 'Rekening Utama', type: 'bank', balance: 1000000, color: '#F97316', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_gopay', name: 'E-Wallet A', type: 'ewallet', balance: 200000, color: '#10B981', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_dana', name: 'E-Wallet B', type: 'ewallet', balance: 100000, color: '#0EA5E9', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_ovo', name: 'E-Wallet C', type: 'ewallet', balance: 50000, color: '#8B5CF6', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_shopeepay', name: 'E-Wallet D', type: 'ewallet', balance: 75000, color: '#EF4444', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_banklain', name: 'Rekening Lain', type: 'bank', balance: 500000, color: '#64748B', archived: false, updatedAt: now, deletedAt: null },
    { id: 'acc_tunai', name: 'Tunai', type: 'cash', balance: 100000, color: '#22C55E', archived: false, updatedAt: now, deletedAt: null },
  ];

  const mkTime = (daysOffset: number, hour: number, min: number): string => {
    const dt = new Date();
    dt.setDate(dt.getDate() + daysOffset);
    dt.setHours(hour, min, 0, 0);
    return dt.toISOString();
  };

  const transactions: Transaction[] = [
    {
      id: 'trx_1',
      type: 'income',
      accountId: 'acc_seabank',
      toAccountId: null,
      amount: 1000000,
      adminFee: 0,
      category: 'Pemasukan',
      merchant: 'Pemasukan Contoh',
      note: 'Contoh transaksi pemasukan',
      occurredAt: mkTime(-4, 8, 10),
      source: 'manual',
      status: 'confirmed',
      rawText: null,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'trx_2',
      type: 'transfer',
      accountId: 'acc_seabank',
      toAccountId: 'acc_gopay',
      amount: 100000,
      adminFee: 0,
      category: 'Transfer',
      merchant: 'Transfer Antar Akun',
      note: 'Contoh transfer antar akun',
      occurredAt: mkTime(-3, 9, 15),
      source: 'manual',
      status: 'confirmed',
      rawText: null,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'trx_3',
      type: 'expense',
      accountId: 'acc_gopay',
      toAccountId: null,
      amount: 20000,
      adminFee: 0,
      category: 'Makan & Minum',
      merchant: 'Merchant Contoh A',
      note: 'Contoh transaksi pengeluaran',
      occurredAt: mkTime(-1, 12, 35),
      source: 'manual',
      status: 'confirmed',
      rawText: null,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'trx_4',
      type: 'expense',
      accountId: 'acc_tunai',
      toAccountId: null,
      amount: 15000,
      adminFee: 0,
      category: 'Print & Kuliah',
      merchant: 'Merchant Contoh B',
      note: 'Contoh transaksi pengeluaran',
      occurredAt: mkTime(-1, 15, 20),
      source: 'manual',
      status: 'confirmed',
      rawText: null,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'trx_5',
      type: 'expense',
      accountId: 'acc_gopay',
      toAccountId: null,
      amount: 20000,
      adminFee: 0,
      category: 'Makanan',
      merchant: 'Merchant Contoh C',
      note: 'Contoh transaksi dari notifikasi',
      occurredAt: mkTime(0, 8, 45),
      source: 'notification',
      status: 'pending_review',
      rawText: 'E-Wallet: Pembayaran sebesar Rp20.000 di Merchant Contoh C berhasil pada 08:45 WIB.',
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'trx_6',
      type: 'expense',
      accountId: 'acc_dana',
      toAccountId: null,
      amount: 15000,
      adminFee: 0,
      category: 'Transportasi',
      merchant: 'Merchant Contoh D',
      note: 'Contoh transaksi transportasi',
      occurredAt: mkTime(0, 7, 30),
      source: 'manual',
      status: 'confirmed',
      rawText: null,
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const habits: Habit[] = [
    { id: 'hab_1', title: 'Review catatan kuliah 20 menit', targetDays: [1, 2, 3, 4, 5], color: '#10B981', archived: false, updatedAt: now, deletedAt: null },
    { id: 'hab_2', title: 'Minum air putih 2 liter', targetDays: [0, 1, 2, 3, 4, 5, 6], color: '#38BDF8', archived: false, updatedAt: now, deletedAt: null },
    { id: 'hab_3', title: 'Latihan algoritma / LeetCode 1 soal', targetDays: [1, 2, 3, 4, 5, 6], color: '#F59E0B', archived: false, updatedAt: now, deletedAt: null },
    { id: 'hab_4', title: 'Tidur sebelum pukul 23:30 WIB', targetDays: [0, 1, 2, 3, 4, 5, 6], color: '#A78BFA', archived: false, updatedAt: now, deletedAt: null },
  ];

  const habitLogs: HabitLog[] = [];
  for (let d = 1; d <= 10; d += 1) {
    const dt = addDaysISO(today, -d);
    if (d <= 6) {
      habitLogs.push({ id: `hlog_1_${d}`, habitId: 'hab_1', date: dt, completed: true, updatedAt: now, deletedAt: null });
    }
    if (d !== 4) {
      habitLogs.push({ id: `hlog_2_${d}`, habitId: 'hab_2', date: dt, completed: true, updatedAt: now, deletedAt: null });
    }
    if (d % 2 === 1) {
      habitLogs.push({ id: `hlog_3_${d}`, habitId: 'hab_3', date: dt, completed: true, updatedAt: now, deletedAt: null });
    }
  }
  habitLogs.push({ id: 'hlog_today_2', habitId: 'hab_2', date: today, completed: true, updatedAt: now, deletedAt: null });

  const focusSessions: FocusSession[] = [
    {
      id: 'foc_1',
      taskId: 'tsk_1',
      taskTitle: 'Laporan Praktikum Basis Data',
      durationMinutes: 50,
      startedAt: mkTime(0, 9, 0),
      endedAt: mkTime(0, 9, 50),
      completed: true,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'foc_2',
      taskId: 'tsk_3',
      taskTitle: 'Belajar Materi Jaringan',
      durationMinutes: 25,
      startedAt: mkTime(-1, 19, 30),
      endedAt: mkTime(-1, 19, 55),
      completed: true,
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const notes: NoteItem[] = [
    {
      id: 'note_1',
      title: 'Ringkasan Materi Basis Data',
      content:
        'Catat konsep dan contoh penggunaan indeks pada basis data.\n- [x] Ringkas materi\n- [ ] Kerjakan latihan',
      courseId: 'crs_bd',
      pinned: true,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'note_2',
      title: 'Checklist Persiapan Presentasi',
      content:
        '- [x] Siapkan materi presentasi\n- [ ] Periksa perangkat presentasi\n- [ ] Tinjau kembali alur demo',
      courseId: 'crs_rpl',
      pinned: false,
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const settings: UserSettings = {
    id: 'default_settings',
    name: 'Mahasiswa Contoh',
    major: 'Program Studi Contoh',
    semester: 1,
    monthlyBudget: 1000000,
    theme: 'dark',
    autoApproveNotif: false,
    lastWalletId: 'acc_gopay',
    classReminderMinutes: 15,
    updatedAt: now,
  };

  return {
    courses,
    attendance,
    tasks,
    accounts,
    transactions,
    notifRules: DEFAULT_NOTIF_RULES,
    habits,
    habitLogs,
    focusSessions,
    notes,
    settings,
  };
}
