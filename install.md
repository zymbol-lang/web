# Download & Install Zymbol

> Native binaries for Linux, Windows, and macOS. VS Code extension with LSP. Or
> compile from source on any platform. Current release: v0.0.12 (public alpha).

This is the Markdown representation of <https://zymbol-lang.org/install.html>.

All assets and their checksum files (`SHA256SUMS_*_linux.txt`, `SHA256_*.txt`):
<https://github.com/zymbol-lang/interpreter/releases/tag/v0.0.12>

This is a concept validation release — Zymbol is in active development. APIs,
syntax, and features may change between versions.

## VS Code extension

Syntax highlighting, semantic tokens, bracket matching, and LSP integration
(hover, go-to-definition, diagnostics).

| Package | Version | Download | SHA256 |
| --- | --- | --- | --- |
| Zymbol-Lang VSIX | v0.1.9 | [zymbol-lang-0.1.9.vsix](https://github.com/zymbol-lang/vscode/releases/download/v0.1.9/zymbol-lang-0.1.9.vsix) | `c0a0e23578c17fc60e0bfcd8998a9c8f04e6609e3d3452b3e8ead1dee84d8d1d` |

```bash
# Install from the .vsix file:
code --install-extension zymbol-lang-0.1.9.vsix

# Or in VS Code: Extensions (Ctrl+Shift+X) → ··· → Install from VSIX…
```

## Windows

MSI installer with automatic PATH setup. Download and run — no manual
configuration needed.

| Arch | Download | SHA256 |
| --- | --- | --- |
| x86_64 | [zymbol_lang_v0.0.12_x86_64_windows.msi](https://github.com/zymbol-lang/interpreter/releases/download/v0.0.12/zymbol_lang_v0.0.12_x86_64_windows.msi) | `52c8826e2c3502def5f362de7e40adbeb345f7e91ae4de0108f790d1e2ae65ab` |

```bash
# After installing, open a new terminal and verify:
zymbol --version
```

**Code signed:** the Windows `.msi` carries a digital signature (Authenticode,
SHA-256) made with the project's own **self-signed** certificate, `CN=zymbol-lang`.
It proves the file is the one that was built and has not been altered; it does
*not* make Windows treat the publisher as trusted, so SmartScreen may still warn.
The `zymbol.exe` inside is not signed. You can read the signature under the file's
Properties → Digital Signatures, or check the SHA256 above.

## macOS

Native binaries — no installer needed. Download, make executable, run.

| Arch | Download | SHA256 |
| --- | --- | --- |
| aarch64 (Apple Silicon) | [zymbol_lang_v0.0.12_aarch64_macos](https://github.com/zymbol-lang/interpreter/releases/download/v0.0.12/zymbol_lang_v0.0.12_aarch64_macos) | `837229b9bae861bb7ac0feae2238c9b14c3867aa2129ef59b434a6e423594159` |
| x86_64 (Intel) | [zymbol_lang_v0.0.12_x86_64_macos](https://github.com/zymbol-lang/interpreter/releases/download/v0.0.12/zymbol_lang_v0.0.12_x86_64_macos) | `50c52bb59fdc22b74f0292254030c5e2010ea30389ab22f836fbf6afedb25dae` |

```bash
# Make it executable and run (replace _aarch64_ with _x86_64_ for Intel)
chmod +x zymbol_lang_v0.0.12_aarch64_macos
./zymbol_lang_v0.0.12_aarch64_macos run hello.zy

# (Optional) Install system-wide
sudo install -m755 zymbol_lang_v0.0.12_aarch64_macos /usr/local/bin/zymbol
```

**First launch warning:** the binary is not signed with a Developer ID and not
notarized, so Gatekeeper blocks it the first time. Clear the quarantine attribute
with `xattr -d com.apple.quarantine ./zymbol_lang_v0.0.12_aarch64_macos`, or open
*System Settings → Privacy & Security* and choose *Open Anyway* after the first
refusal. The Finder's right-click → Open works for apps, not reliably for a
command-line binary.

## Linux packages

The packages (`.deb`, `.rpm`, `.pkg.tar.zst`) install `zymbol` to
`/usr/bin/zymbol`. The static binary runs directly without installing — no
dependencies needed.

| Arch | Format | Download | SHA256 |
| --- | --- | --- | --- |
| x86_64 | `.deb` Debian / Ubuntu | [zymbol_lang_v0.0.12_x86_64.deb](https://github.com/zymbol-lang/interpreter/releases/download/v0.0.12/zymbol_lang_v0.0.12_x86_64.deb) | `8b8bc90e6fdc08e237a71fcc2739e6fa7bd0ffaf717556aa80de259bf34d628f` |
| x86_64 | `.rpm` Fedora / RHEL | [zymbol_lang_v0.0.12_x86_64.rpm](https://github.com/zymbol-lang/interpreter/releases/download/v0.0.12/zymbol_lang_v0.0.12_x86_64.rpm) | `6d15ad8921cd169d1e56d76946a774d33b99b2b5a183197ce41bbff34b13d890` |
| x86_64 | `.pkg.tar.zst` Arch Linux | [zymbol_lang_v0.0.12_x86_64.pkg.tar.zst](https://github.com/zymbol-lang/interpreter/releases/download/v0.0.12/zymbol_lang_v0.0.12_x86_64.pkg.tar.zst) | `7ea79b5dbb1cc7ab94099bf873abd5d75f1862a66d63f9b37094c7ad7199a632` |
| x86_64 | static binary, any Linux (musl) | [zymbol_lang_v0.0.12_x86_64_linux](https://github.com/zymbol-lang/interpreter/releases/download/v0.0.12/zymbol_lang_v0.0.12_x86_64_linux) | `3c60a1cee9b266fdee2714b66ab3550d4c56bdfcbe76de7a6ff61e46a5f29406` |
| aarch64 | `.deb` Debian / Ubuntu | [zymbol_lang_v0.0.12_aarch64.deb](https://github.com/zymbol-lang/interpreter/releases/download/v0.0.12/zymbol_lang_v0.0.12_aarch64.deb) | `ea49202e45d2eda7e6425652e29d54a59c5b1a6c4b53203bf6e50479d54a829a` |
| aarch64 | `.rpm` Fedora / RHEL | [zymbol_lang_v0.0.12_aarch64.rpm](https://github.com/zymbol-lang/interpreter/releases/download/v0.0.12/zymbol_lang_v0.0.12_aarch64.rpm) | `a1d2729682866e065da028b075138d822cc5f16832f58d1ba49baf3af7abf6a1` |
| aarch64 | `.pkg.tar.zst` Arch Linux | [zymbol_lang_v0.0.12_aarch64.pkg.tar.zst](https://github.com/zymbol-lang/interpreter/releases/download/v0.0.12/zymbol_lang_v0.0.12_aarch64.pkg.tar.zst) | `213e494ed607355e2e2305befa15d42289b2670bba1468e233e526933a294649` |
| aarch64 | static binary, any Linux (musl) | [zymbol_lang_v0.0.12_aarch64_linux](https://github.com/zymbol-lang/interpreter/releases/download/v0.0.12/zymbol_lang_v0.0.12_aarch64_linux) | `badc990cd9770fd306a3416911a3d49dbeeb183c77141906f97eccba724668e1` |

Verifying a download — put your architecture's checksum file from the release
page, `SHA256SUMS_x86_64_linux.txt` or `SHA256SUMS_aarch64_linux.txt`, next to the
package, then:

```bash
sha256sum --ignore-missing -c SHA256SUMS_x86_64_linux.txt   # or SHA256SUMS_aarch64_linux.txt
```

Using the static binary, no installation needed:

```bash
# Make it executable (x86_64)
chmod +x zymbol_lang_v0.0.12_x86_64_linux

# Run a file
./zymbol_lang_v0.0.12_x86_64_linux run hello.zy

# (Optional) Install system-wide
sudo install -m755 zymbol_lang_v0.0.12_x86_64_linux /usr/local/bin/zymbol
```

## Compile from source

Works on Linux, macOS, and Windows. Requires [Rust stable
(rustup)](https://rustup.rs).

```bash
# 1 — Clone the interpreter repository
git clone https://github.com/zymbol-lang/interpreter
cd interpreter

# 2 — Build optimized release binary
cargo build --release
# Binary: target/release/zymbol

# 3 — (Optional) Install system-wide on Linux / macOS
sudo install -m755 target/release/zymbol /usr/local/bin/zymbol

# 4 — Verify
zymbol --version
```

## After installing

```bash
zymbol run file.zy          # tree-walker interpreter (default)
zymbol run --vm file.zy     # register VM (faster; how much depends on the program)
zymbol repl                 # interactive REPL
zymbol check file.zy        # syntax and semantic check only
zymbol fmt file.zy --write  # format in place
```

No install needed to try the language: <https://zymbol-lang.org/playground.html>
([Markdown](playground.md)).
