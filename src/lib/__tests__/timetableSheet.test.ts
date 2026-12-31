import { parseSheet } from '../timetableSheet'

const good = '6:30,7:00,8:19,12:11,12:45,13:47,14:30,16:03,17:33,18:00'

it('reads the days, corrects 12-hour times and explains rows it cannot read', () => {
  const sheet = parseSheet([
    'Date,Fajr,Fajr-Jamaat,Sunrise,Dhuhr,Dhuhr-Jamaat,Asr,Asr-Jamaat,Maghrib,Isha,Isha-Jamaat',
    `1/2/2027,${good.replace('17:33,18:00', '5:33,6:00')}`,
    ',,,,,,,,,,',
    `31/02/2027,${good}`,
    '28/02/2027,6:30',
    '03/02/2027,,,,,,,,,,',
    `04/02/2027,${good.replace('14:30', '')}`,
    '',
  ].join('\r\n'))
  expect(Object.keys(sheet.days)).toEqual(['01/02/2027', '04/02/2027'])
  expect(sheet.days['01/02/2027']).toMatchObject({ fajrStart: '6:30', ishaStart: '17:33', ishaJamaat: '18:00' })
  expect(sheet.days['04/02/2027'].asrJamaat).toBe('')
  expect(sheet.skipped).toEqual(['Row 4: "31/02/2027" is not a date (use DD/MM/YYYY)', 'Row 5: some columns are missing'])
})
