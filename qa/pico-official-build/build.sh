set -euo pipefail
umask 077
export HOME="$RUNNER_TEMP/pico-build-home"
mkdir -p "$HOME" /tmp/pico-compiler /tmp/pico-build-output
[ "$(df -Pk /tmp | awk 'END{print $4}')" -gt 5000000 ] || { echo COMPILER_DISK_GUARD;exit 1; }
[ "$(awk '/MemAvailable:/{print $2}' /proc/meminfo)" -gt 5000000 ] || { echo COMPILER_MEMORY_GUARD;exit 1; }
URL='https://storage.googleapis.com/webassembly/emscripten-releases-builds/linux/c2655005234810c7c42e02a18e4696554abe0352/wasm-binaries.tar.xz?generation=1734131446895533'
curl --proto '=https' --fail --silent --show-error --max-time 150 --max-filesize 302391704 -o /tmp/pico-compiler.tar.xz "$URL"
[ "$(stat -c %s /tmp/pico-compiler.tar.xz)" = 302391704 ] || { echo COMPILER_SIZE_MISMATCH;exit 1; }
cat >/tmp/pico-crc.c <<'C'
#include <stdint.h>
#include <stdio.h>
int main(int argc,char**argv){if(argc!=2)return 1;FILE*f=fopen(argv[1],"rb");if(!f)return 2;uint32_t tab[256];for(unsigned i=0;i<256;i++){uint32_t c=i;for(int j=0;j<8;j++)c=(c>>1)^((c&1)?0x82f63b78U:0);tab[i]=c;}static unsigned char buf[1<<20];uint32_t c=~0U;size_t n;while((n=fread(buf,1,sizeof(buf),f)))for(size_t i=0;i<n;i++)c=tab[(c^buf[i])&255]^(c>>8);if(ferror(f))return 3;fclose(f);printf("%08x\n",~c);return 0;}
C
cc -O3 /tmp/pico-crc.c -o /tmp/pico-crc
[ "$(/tmp/pico-crc /tmp/pico-compiler.tar.xz)" = 8c46bc79 ] || { echo COMPILER_CRC_MISMATCH;exit 1; }
sha256sum /tmp/pico-compiler.tar.xz | tee /tmp/pico-build-output/compiler.sha256
# Official immutable release archive, no extraction outside ephemeral directory.
tar -xJf /tmp/pico-compiler.tar.xz --no-same-owner --no-same-permissions -C /tmp/pico-compiler
mapfile -t EMS < <(find /tmp/pico-compiler -type f -path '*/emscripten/emcc' -print)
[ "${#EMS[@]}" = 1 ] || { echo COMPILER_LAYOUT;exit 1; }
EMSCRIPTEN_ROOT=$(dirname "${EMS[0]}")
UPSTREAM=$(dirname "$EMSCRIPTEN_ROOT")
export PATH="$EMSCRIPTEN_ROOT:$PATH"
export EM_CONFIG=/tmp/pico-emscripten.config
printf "LLVM_ROOT = '%s/bin'\nBINARYEN_ROOT = '%s'\nEMSCRIPTEN_ROOT = '%s'\nNODE_JS = '%s'\n" "$UPSTREAM" "$UPSTREAM" "$EMSCRIPTEN_ROOT" "$(command -v node)" > "$EM_CONFIG"
emcc --version | tee /tmp/pico-build-output/compiler-version.txt
grep -q '3.1.74' /tmp/pico-build-output/compiler-version.txt || { echo COMPILER_VERSION_MISMATCH;exit 1; }
git init -q /tmp/pico-espeak-wrapper
git -C /tmp/pico-espeak-wrapper fetch -q --depth 1 https://github.com/dewana-sl/kittentts-espeak-ng.git 4ad7176b97118af857d1140bd9a5910dd61796d6
git -C /tmp/pico-espeak-wrapper checkout -q FETCH_HEAD
[ "$(git -C /tmp/pico-espeak-wrapper rev-parse HEAD)" = 4ad7176b97118af857d1140bd9a5910dd61796d6 ]
export KITTENTTS_ESPEAK_CACHE=/tmp/pico-espeak-cache
(
  cd /tmp/pico-espeak-wrapper
  timeout 240s node scripts/build-espeak-ng.js
  npm ci --ignore-scripts --no-audit --no-fund --registry https://registry.npmjs.org
  npm run build:ts
)
[ "$(git -C /tmp/pico-espeak-cache/espeak-ng-1.52.0 rev-parse HEAD)" = 4870adfa25b1a32b4361592f1be8a40337c58d6c ]
[ "$(stat -c %s /tmp/pico-espeak-wrapper/lib/generated/espeakng-runtime.js)" -lt 3000000 ]
sha256sum /tmp/pico-espeak-wrapper/lib/generated/espeakng-runtime.js | tee /tmp/pico-build-output/runtime.sha256
git -C /tmp/pico-espeak-wrapper archive --format=tar.gz -o /tmp/pico-build-output/official-wrapper-source.tar.gz HEAD
git -C /tmp/pico-espeak-cache/espeak-ng-1.52.0 archive --format=tar.gz -o /tmp/pico-build-output/espeak-ng-1.52.0-source.tar.gz HEAD
cp /tmp/pico-espeak-wrapper/LICENSE /tmp/pico-build-output/GPL-3.0.txt
printf '%s\n' "Official wrapper source dewana-sl/kittentts-espeak-ng 4ad7176b97118af857d1140bd9a5910dd61796d6; GPL-3.0-or-later. Exact eSpeak source 4870adfa25b1a32b4361592f1be8a40337c58d6c; GPL-3.0-or-later with upstream component notices in archive. Emscripten version3.1.74, official release build c2655005234810c7c42e02a18e4696554abe0352, emsdk source tag commit3d6d8ee910466516a53e665b86458faa81dae9ba. Compiler archive immutable object generation1734131446895533, CRC32C8c46bc79. Build source and commands retained. Private canary; no production integration." > /tmp/pico-build-output/NOTICE.txt
echo ESPEAK_OFFICIAL_SOURCE_COMPILE_PASS
