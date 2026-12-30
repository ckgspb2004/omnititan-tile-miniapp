import os,pathlib,subprocess,resource,signal,time,json,sys,stat
def fail(s):raise RuntimeError(s)
def check(v,s):
 if not v:fail(s)
def bounded_pip(args,env):
    # Separate process group, hard resource caps, no package scripts/builds, no network.
    def limit_child():
        resource.setrlimit(resource.RLIMIT_AS,(256*1024*1024,256*1024*1024))
        resource.setrlimit(resource.RLIMIT_CPU,(20,25))
        os.nice(15)
    proc=subprocess.Popen(args,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True,preexec_fn=limit_child)
    try:check(proc.wait(timeout=75)==0,"OFFLINE_PIP_FAILED")
    except subprocess.TimeoutExpired:
        try:os.killpg(proc.pid,signal.SIGKILL)
        except ProcessLookupError:pass
        proc.wait();fail("OFFLINE_PIP_TIMEOUT")

base=pathlib.Path("/tmp/pico-bounded-pip-only");w=base/"wheels";d=base/"deps"
assert len(list(w.glob("*.whl")))==9 and all(x.stat().st_uid==0 and not(x.stat().st_mode&0o222) for x in w.iterdir())
env={"PATH":"/usr/bin:/bin","LANG":"C.UTF-8","PYTHONNOUSERSITE":"1","PIP_DISABLE_PIP_VERSION_CHECK":"1","PIP_NO_INDEX":"1","OMP_NUM_THREADS":"1","OPENBLAS_NUM_THREADS":"1"}
t=time.monotonic();bounded_pip([sys.executable,"-m","pip","--isolated","install","--no-index","--find-links",str(w),"--require-hashes","--no-deps","--no-compile","--disable-pip-version-check","--target",str(d),"-r",str(w/"requirements.txt")],env)
files=[x for x in d.rglob("*") if x.is_file()];assert files and not any(x.is_symlink() for x in d.rglob("*"))
print("BOUNDED_OFFLINE_PIP_PASS",json.dumps({"wall_ms":round((time.monotonic()-t)*1000),"child_max_rss_kib":resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss,"files":len(files),"bytes":sum(x.stat().st_size for x in files),"actual_model_calls":0,"bound":"AS256MiB CPU20/25s nice15 wall75s"}))
