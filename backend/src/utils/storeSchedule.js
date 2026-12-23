const prisma = require('../config/db');

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return h * 60 + m;
};

const getWibMinutesNow = () => {
  const wibStr = new Date().toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  return toMinutes(wibStr);
};

const isTimeWithinRange = (nowMin, openMin, closeMin) => {
  if (openMin === closeMin) return true;
  if (openMin < closeMin) {
    return nowMin >= openMin && nowMin < closeMin;
  }
  // Mendukung jadwal lintas tengah malam (misal 17:00 - 02:00)
  return nowMin >= openMin || nowMin < closeMin;
};

const getStoreSchedule = async () => {
  let setting = await prisma.pengaturanToko.findUnique({ where: { id: 1 } });
  if (!setting) {
    setting = await prisma.pengaturanToko.create({
      data: {
        id: 1,
        autoJadwal: false,
        jamBuka: '08:00',
        jamTutup: '21:00'
      }
    });
  }

  const nowMin = getWibMinutesNow();
  const openMin = toMinutes(setting.jamBuka);
  const closeMin = toMinutes(setting.jamTutup);
  const isWithinHours = isTimeWithinRange(nowMin, openMin, closeMin);

  return {
    autoJadwal: setting.autoJadwal,
    jamBuka: setting.jamBuka,
    jamTutup: setting.jamTutup,
    isWithinHours
  };
};

module.exports = {
  TIME_REGEX,
  getStoreSchedule
};
