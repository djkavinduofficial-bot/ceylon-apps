"""Python/Tkinter desktop integration. Call check_updates(root, ...) after opening UI."""
import json, threading, urllib.request, urllib.parse, webbrowser
from tkinter import messagebox

def check_updates(root, base, app_id, installed_code, interval_ms=900000):
    base = base.rstrip('/')
    seen = set()
    def check():
        def worker():
            try:
                url = f'{base}/api/updates/{urllib.parse.quote(app_id, safe="")}/windows?installed={int(installed_code)}'
                with urllib.request.urlopen(url, timeout=10) as res:
                    data = json.load(res)
                if data.get('updateAvailable'):
                    root.after(0, lambda: show(data))
            except Exception:
                pass  # Offline: leave app usable and retry later.
        threading.Thread(target=worker, daemon=True).start()
        root.after(interval_ms, check)
    def show(data):
        code = data['code']
        if code in seen: return
        seen.add(code)
        if messagebox.askyesno('Ceylora Store • Update available', f"Version {data['version']}\n\n{data['message']}\n\nOpen update page now?"):
            webbrowser.open(urllib.parse.urljoin(base+'/', data['updateUrl']))
    check()
