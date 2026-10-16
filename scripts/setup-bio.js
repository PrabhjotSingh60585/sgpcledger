const mysql = require('mysql2/promise');
async function setup() {
  const connection = await mysql.createConnection({
    host: '127.0.0.1',
    user: 'root',
    password: '',
    database: 'sgpc ledger'
  });
  
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS AttendanceLogs (
      Id INT AUTO_INCREMENT PRIMARY KEY,
      EmployeeCode VARCHAR(50) NOT NULL,
      LogDate DATE NOT NULL,
      LogTime TIME NOT NULL,
      Direction VARCHAR(10) DEFAULT 'In',
      DeviceId VARCHAR(50)
    )
  `);
  
  // Insert some test data so the sync has something to pull!
  await connection.execute(`
    INSERT INTO AttendanceLogs (EmployeeCode, LogDate, LogTime, Direction, DeviceId) 
    VALUES 
    ('EMP001', CURDATE(), '09:00:00', 'In', 'MainGate'),
    ('EMP002', CURDATE(), '09:15:00', 'In', 'MainGate')
  `);
  
  console.log('Table AttendanceLogs created successfully with test data!');
  await connection.end();
}
setup().catch(console.error);
