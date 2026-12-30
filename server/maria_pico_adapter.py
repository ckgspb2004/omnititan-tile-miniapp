"""Existing-service optional native Pico; explicit non-root identity, no default change."""
import os,pathlib,subprocess,threading,pwd,stat,hashlib,tempfile
ENGINE="pico-experimental"
RESPONSE_ENGINE="kitten-pico-olga-native"
TIMEOUT=12
MIN_AVAILABLE_KIB=1200000
MAX_WAV=1000000
WORKER_SHA="b525e90f498b966801ef9594536e331a3e60596e234ea6f64ea61a2060acfa52"
class PicoUnavailable(Exception):pass
def secure_readonly(p,kind):
    try:
        st=p.lstat()
        return st.st_uid==0 and not(stat.S_IMODE(st.st_mode)&0o222) and (stat.S_ISDIR(st.st_mode) if kind=="dir" else stat.S_ISREG(st.st_mode))
    except OSError:return False
class PicoAdapter:
    def __init__(self):
        self.enabled=os.environ.get("MARIA_ENABLE_PICO")=="1"
        self.python=pathlib.Path(os.environ.get("MARIA_PICO_PYTHON",""))
        self.assets=pathlib.Path(os.environ.get("MARIA_PICO_ASSETS",""))
        self.deps=pathlib.Path(os.environ.get("MARIA_PICO_DEPS",""))
        self.worker=self.assets.parent/"maria_pico_worker.py"
        self.user=os.environ.get("MARIA_PICO_USER","")
        self.uid=os.environ.get("MARIA_PICO_UID","")
        self.gid=os.environ.get("MARIA_PICO_GID","")
        self.lock=threading.Lock()
    def acquire(self):return not self.enabled or self.lock.acquire(blocking=False)
    def release(self):
        if self.enabled:self.lock.release()
    def identity(self):
        if os.geteuid()!=0 or not self.user or not self.uid.isdecimal() or not self.gid.isdecimal():raise PicoUnavailable()
        try:p=pwd.getpwnam(self.user)
        except KeyError:raise PicoUnavailable()
        if p.pw_uid==0 or p.pw_gid==0 or (p.pw_uid,p.pw_gid)!=(int(self.uid),int(self.gid)):raise PicoUnavailable()
        return p.pw_uid,p.pw_gid
    def generate(self,text,output):
        if not self.enabled:raise PicoUnavailable()
        uid,gid=self.identity()
        if not (self.python.is_absolute() and self.python.is_file() and self.assets.is_absolute() and self.deps==self.assets.parent/"deps"):
            raise PicoUnavailable()
        if not all(secure_readonly(p,"dir") for p in (self.assets.parent,self.assets,self.deps)) or not secure_readonly(self.worker,"file"):raise PicoUnavailable()
        if hashlib.sha256(self.worker.read_bytes()).hexdigest()!=WORKER_SHA:raise PicoUnavailable()
        try:
            pst=self.python.resolve(strict=True).stat()
            if pst.st_uid!=0 or not stat.S_ISREG(pst.st_mode) or stat.S_IMODE(pst.st_mode)&0o022:raise PicoUnavailable()
            available=next(int(x.split()[1]) for x in pathlib.Path("/proc/meminfo").read_text().splitlines() if x.startswith("MemAvailable:"))
        except (OSError,StopIteration,ValueError):raise PicoUnavailable()
        if available<MIN_AVAILABLE_KIB:raise PicoUnavailable()
        # Only the exact parent-created private output directory is temporarily handed to this child.
        folder=output.parent
        try:
            st=folder.lstat()
            if not(folder.is_absolute() and folder.parent==pathlib.Path(tempfile.gettempdir()) and folder.name.startswith("maria-tts-") and stat.S_ISDIR(st.st_mode) and st.st_uid==0 and stat.S_IMODE(st.st_mode)==0o700 and output.name=="voice.wav" and not output.exists()):raise PicoUnavailable()
            os.chown(folder,uid,gid)
        except OSError:raise PicoUnavailable()
        try:
            env={"PATH":"/usr/bin:/bin","LANG":"C.UTF-8","PYTHONNOUSERSITE":"1","PYTHONDONTWRITEBYTECODE":"1","OMP_NUM_THREADS":"1","OPENBLAS_NUM_THREADS":"1","MKL_NUM_THREADS":"1","PYTHONPATH":str(self.deps),"PICO_EXPECT_UID":str(uid),"PICO_EXPECT_GID":str(gid)}
            try:subprocess.run([str(self.python),"-B",str(self.worker),"--assets",str(self.assets),"--output",str(output)],input=text.encode("utf-8"),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=env,timeout=TIMEOUT,check=True,user=uid,group=gid,extra_groups=())
            except (OSError,subprocess.CalledProcessError,subprocess.TimeoutExpired):raise PicoUnavailable()
        finally:
            # Reclaim the parent-created directory before inspecting a child-controlled path.
            os.chown(folder,0,0);os.chmod(folder,0o700)
        try:
            fd=os.open(output,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
            with os.fdopen(fd,"rb") as f:
                st=os.fstat(f.fileno())
                if not(stat.S_ISREG(st.st_mode) and st.st_uid==uid and st.st_nlink==1 and 44<st.st_size<=MAX_WAV):raise PicoUnavailable()
                raw=f.read(MAX_WAV+1)
                if len(raw)!=st.st_size:raise PicoUnavailable()
            # Fresh parent-owned inode, no child-held handle survives into the returned audio.
            fd,tmp=tempfile.mkstemp(prefix="checked-",dir=folder)
            try:
                with os.fdopen(fd,"wb") as f:f.write(raw);f.flush();os.fsync(f.fileno())
                os.replace(tmp,output)
            finally:
                if os.path.exists(tmp):os.unlink(tmp)
        except OSError:raise PicoUnavailable()
