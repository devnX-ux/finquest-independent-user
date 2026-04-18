const PDFDocument = require('pdfkit');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

async function generateDemoPDF() {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const filePath = path.join(__dirname, 'marta_statement.pdf');
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    // Header
    doc.font('Courier-Bold').fontSize(18).text('Revolut', { align: 'left' });
    doc.font('Courier').fontSize(10).text('March 2026 Statement', { align: 'right' });
    doc.moveDown();

    // Account Holder
    doc.font('Courier-Bold').fontSize(12).text('Account Holder: Marta K.');
    doc.font('Courier').fontSize(10).text('Account Number: REVO1234567890');
    doc.text('Period: 01 Mar 2026 - 31 Mar 2026');
    doc.moveDown();

    // Summary
    doc.font('Courier-Bold').text('Summary');
    doc.font('Courier').text('Opening Balance:              €0.00');
    doc.text('Total Income:              €2,800.00');
    doc.text('Total Expenses:            -€2,757.00');
    doc.text('Closing Balance:              €43.00');
    doc.moveDown();

    // Transactions Header
    doc.font('Courier-Bold').text('DATE      DESCRIPTION                          AMOUNT     BALANCE');
    doc.text('--------------------------------------------------------------------------');

    const txns = [
        { date: '01 Mar', desc: 'Income / Salary Transfer', amt: '+2,800.00', bal: '2,800.00' },
        { date: '02 Mar', desc: 'Rent Payment - 31 High St', amt: '-750.00', bal: '2,050.00' },
        { date: '03 Mar', desc: 'Bolt Food - Riga', amt: '-6.20', bal: '2,043.80' },
        { date: '03 Mar', desc: 'Starbucks coffee', amt: '-8.00', bal: '2,035.80' },
        { date: '04 Mar', desc: 'Bolt Food - Riga', amt: '-5.80', bal: '2,030.00' },
        { date: '04 Mar', desc: 'Spotify Premium', amt: '-9.99', bal: '2,020.01' },
        { date: '05 Mar', desc: 'Starbucks coffee', amt: '-8.00', bal: '2,012.01' },
        { date: '05 Mar', desc: 'Alus Bars', amt: '-12.00', bal: '2,000.01' },
        { date: '06 Mar', desc: 'Skyline Bar', amt: '-25.00', bal: '1,975.01' },
        { date: '07 Mar', desc: 'Rimi Supermarket', amt: '-45.00', bal: '1,930.01' },
        { date: '08 Mar', desc: 'Narvesen Kiosk', amt: '-4.20', bal: '1,925.81' },
        { date: '09 Mar', desc: 'Bolt Food - Riga', amt: '-7.10', bal: '1,918.71' },
        { date: '10 Mar', desc: 'Temu.com', amt: '-12.00', bal: '1,906.71' },
        { date: '11 Mar', desc: 'SmartGym Monthly', amt: '-24.00', bal: '1,882.71' },
        { date: '12 Mar', desc: 'Alus Bars', amt: '-15.00', bal: '1,867.71' },
        { date: '13 Mar', desc: 'Skyline Bar', amt: '-20.00', bal: '1,847.71' },
        { date: '14 Mar', desc: 'Bolt Ride - Riga', amt: '-8.50', bal: '1,839.21' },
        { date: '15 Mar', desc: 'Narvesen Kiosk', amt: '-3.80', bal: '1,835.41' },
        { date: '16 Mar', desc: 'Costa Coffee', amt: '-8.00', bal: '1,827.41' },
        { date: '17 Mar', desc: 'Bolt Food - Riga', amt: '-6.50', bal: '1,820.91' },
        { date: '18 Mar', desc: 'Temu.com', amt: '-25.00', bal: '1,795.91' },
        { date: '18 Mar', desc: 'Pharmacy - Riga', amt: '-12.00', bal: '1,783.91' },
        { date: '19 Mar', desc: 'Alus Bars', amt: '-10.00', bal: '1,773.91' },
        { date: '20 Mar', desc: 'Skyline Bar', amt: '-20.00', bal: '1,753.91' },
        { date: '21 Mar', desc: 'Rimi Supermarket', amt: '-35.00', bal: '1,718.91' },
        { date: '22 Mar', desc: 'Bolt Ride - Riga', amt: '-12.00', bal: '1,706.91' },
        { date: '23 Mar', desc: 'Bolt Food - Riga', amt: '-6.00', bal: '1,700.91' },
        { date: '24 Mar', desc: 'Spotify Premium (Duplicate)', amt: '-9.99', bal: '1,690.92' },
        { date: '25 Mar', desc: 'Narvesen Kiosk', amt: '-4.50', bal: '1,686.42' },
        { date: '26 Mar', desc: 'Alus Bars', amt: '-12.00', bal: '1,674.42' },
        { date: '27 Mar', desc: 'Skyline Bar', amt: '-12.00', bal: '1,662.42' },
        { date: '28 Mar', desc: 'Temu.com', amt: '-14.00', bal: '1,648.42' },
        { date: '29 Mar', desc: 'Bolt Ride - Riga', amt: '-9.50', bal: '1,638.92' },
        { date: '30 Mar', desc: 'Narvesen Kiosk', amt: '-3.50', bal: '1,635.42' },
        { date: '31 Mar', desc: 'Misc Essentials / Misc', amt: '-1,592.42', bal: '43.00' }
    ];

    txns.forEach(t => {
        doc.font('Courier').fontSize(9).text(`${t.date.padEnd(10)} ${t.desc.padEnd(35)} ${t.amt.padStart(10)} ${t.bal.padStart(10)}`);
    });

    doc.end();

    return new Promise((resolve) => {
        stream.on('finish', () => {
            const buffer = fs.readFileSync(filePath);
            const hash = crypto.createHash('sha256').update(buffer).digest('hex');
            resolve(hash);
        });
    });
}

generateDemoPDF().then(hash => {
    const configDir = path.join(__dirname, 'config');
    if (!fs.existsSync(configDir)) fs.mkdirSync(configDir);

    const demoMode = { goldenHash: hash, enabled: true };
    fs.writeFileSync(path.join(configDir, 'demo-mode.json'), JSON.stringify(demoMode, null, 2));
    console.log(`✅ Demo PDF generated. Hash: ${hash}`);
});
