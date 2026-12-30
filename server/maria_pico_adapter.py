"""Opt-in one-shot Pico runtime in the existing Maria service. Disabled by default."""
import os, pathlib, subprocess, threading
ENGINE="pico-experimental"
RESPONSE_ENGINE="kitten-pico-olga-native"
TIMEOUT=12
MIN_AVAILABLE_KIB=1200000
class PicoUnavailable(Exception):pass
class PicoAdapter:
    def __init__(self):
        self.enabled=os.environ.get("MARIA_ENABLE_PICO")=="1"
        self.python=pathlib.Path(os.environ.get("MARIA_PICO_PYTHON",""))
        self.assets=pathlib.Path(os.environ.get("MARIA_PICO_ASSETS",""))
        self.deps=os.environ.get("MARIA_PICO_DEPS","")
        self.worker=pathlib.Path(__file__).resolve().with_name("maria_pico_worker.py")
        self.lock=threading.Lock()
    def acquire(self):
        return not self.enabled or self.lock.acquire(blocking=False)
    def release(self):
        if self.enabled:self.lock.release()
    def generate(self,text,output):
        if not self.enabled:raise PicoUnavailable()
        if not (self.python.is_absolute() and self.python.is_file() and self.assets.is_absolute() and self.assets.is_dir() and self.worker.is_file()):
            raise PicoUnavailable()
        if self.deps and (not pathlib.Path(self.deps).is_absolute() or not pathlib.Path(self.deps).is_dir()):raise PicoUnavailable()
        try:
            available=next(int(x.split()[1]) for x in pathlib.Path("/proc/meminfo").read_text().splitlines() if x.startswith("MemAvailable:"))
        except (OSError,StopIteration,ValueError):raise PicoUnavailable()
        if available<MIN_AVAILABLE_KIB:raise PicoUnavailable()
        # No inherited credentials, no text in argv, no raw stdout/stderr or request logs.
        env={"PATH":"/usr/bin:/bin","LANG":"C.UTF-8","PYTHONNOUSERSITE":"1","OMP_NUM_THREADS":"1","OPENBLAS_NUM_THREADS":"1","MKL_NUM_THREADS":"1"}
        if self.deps:env["PYTHONPATH"]=self.deps
        try:
            subprocess.run([str(self.python),"-B",str(self.worker),"--assets",str(self.assets),"--output",str(output)],input=text.encode("utf-8"),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=env,timeout=TIMEOUT,check=True)
        except (OSError,subprocess.CalledProcessError,subprocess.TimeoutExpired):raise PicoUnavailable()
        if not output.is_file():raise PicoUnavailable()
