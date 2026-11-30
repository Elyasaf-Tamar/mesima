import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class WindowsInstaller(unittest.TestCase):
    def test_powershell_script_survives_windows_powershell_51(self):
        raw=(ROOT/'Install-Mesima.ps1').read_bytes()
        self.assertTrue(raw.startswith(b'\xef\xbb\xbf'),'needs a UTF-8 BOM')
        body=raw[3:]
        # Without a BOM, PowerShell 5.1 decodes as ANSI; Hebrew bytes became
        # curly quotes and broke parsing, so the script must stay ASCII.
        self.assertTrue(all(b<128 for b in body),'must stay ASCII')
        text=body.decode()
        for needed in ('Read-Host','Unblock-File','Stop-Process','catch'):
            self.assertIn(needed,text)
    def test_cmd_launcher_bypasses_execution_policy_and_is_packaged(self):
        cmd=(ROOT/'Install-Mesima.cmd').read_text()
        self.assertIn('-ExecutionPolicy Bypass',cmd);self.assertIn('Install-Mesima.ps1',cmd)
        self.assertIn("'Install-Mesima.cmd'",(ROOT/'tools/archive-windows.py').read_text())
if __name__=='__main__':unittest.main()
