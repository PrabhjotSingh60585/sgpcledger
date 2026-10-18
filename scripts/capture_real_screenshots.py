import subprocess
import os

chrome = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
base_dir = os.path.abspath('docs/user-manual/screenshots')
os.makedirs(base_dir, exist_ok=True)

targets = [
    ('portal_selection.png', 'http://localhost:3000'),
    ('staff_portal.png', 'http://localhost:3000/login/staff'),
    ('branch_portal.png', 'http://localhost:3000/login/branch'),
    ('admin_portal.png', 'http://localhost:3000/login/admin'),
    ('executive_portal.png', 'http://localhost:3000/login/executive'),
    ('salary_management.png', 'http://localhost:3000/dashboard/salary'),
    ('advances_workflow.png', 'http://localhost:3000/dashboard/advances'),
    ('audit_records.png', 'http://localhost:3000/dashboard/attendance'),
    ('fee_collection.png', 'http://localhost:3000/dashboard/fees'),
    ('banking_reconciliation.png', 'http://localhost:3000/dashboard/bank'),
    ('budget_system.png', 'http://localhost:3000/dashboard/budget'),
    ('bill_processing.png', 'http://localhost:3000/dashboard/bills'),
    ('user_management.png', 'http://localhost:3000/dashboard/user-management'),
    ('timetable_academics.png', 'http://localhost:3000/dashboard/timetable'),
    ('certificates_generator.png', 'http://localhost:3000/dashboard/certificates'),
    ('dispatch_dak.png', 'http://localhost:3000/dashboard/dispatch'),
    ('help_desk.png', 'http://localhost:3000/dashboard/help'),
    ('reports_audit.png', 'http://localhost:3000/dashboard/reports'),
]

for filename, url in targets:
    out_file = os.path.join(base_dir, filename)
    cmd = [
        chrome,
        '--headless=new',
        '--disable-gpu',
        '--virtual-time-budget=3000',
        '--window-size=1280,850',
        f'--screenshot={out_file}',
        url
    ]
    try:
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
        print(f"Captured {filename} from {url} -> returncode: {res.returncode}")
    except Exception as e:
        print(f"Failed {filename}: {e}")
