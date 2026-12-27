# Zero-Float Improved Bounds on Terence Tao's `optimizationproblems`: `[89e]` ($K_8$ Ramsey Multiplicity) & `[111a]` (Maximum Planar Triangulations)

> **Status:** PUBLIC Research Archive · **[Interactive Paper Website](https://thelarkinn.github.io/tao-ramsey-k8-and-triangulations-records/)** · **[Paper PDF](paper/PAPER_TAO_89E_AND_111A.pdf)** · **2** independently zero-float verified improved bounds on `teorth/optimizationproblems` (**zero IEEE-754 floating-point arithmetic** in certification, **10/10** planted-error negative controls rejected) · Sealed with an **RFC 3161 FreeTSA cryptographic timestamp** (`timestamps/`).

---

## 1. Constant `[89e]` ($K_8$ Ramsey Multiplicity): $1{,}821.8\times$ Deeper $\mathbb{F}_2^{14}$ Negative-Cubic Lift

Constant `[89e]` asks for the infimum monochromatic $K_8$ homomorphism density $C_{89e} = \inf_W [t(K_8, W) + t(K_8, 1 - W)]$ over symmetric graphons $W : [0, 1]^2 \to [0, 1]$. Lifting Bus2026's $8{,}192$-vertex $\mathbb{F}_2^{13}$ graphon by a single antipodal coordinate bit $b_{14} \in \mathbb{F}_2$ ($16{,}384$ vertices, denominator $s = 1000$ — **half** of Bus2026's $s = 2000$) activates the negative cubic triangle channel $T(p_0, p_1, p_1) < 0$ while keeping every linear and degree term invariant:

$$C_{89e} \;\le\; 0.630203021839 \times 2^{-27} \qquad (\Delta = -1.3665 \times 10^{-6} \cdot 2^{-27}\text{ vs. [Bus2026]}).$$

![Terence Tao 89e Negative-Cubic Lift](assets/01_tao_89e_negative_cubic_lift.svg)

### Universal $M$-Part Cubic Ceiling Theorem & 5-Layer 488-Bit Zero-Float CRT Audit

We further prove that for any $M$-part zero-row-sum blowup $A_i = p_i J_M + B_i \in [0, 1]^{M \times M}$, $\frac{1}{M^3}\mathrm{Tr}(A_0 A_1^2) = (1-p_0)(1-p_1)^2 - \frac{1}{M^3}\mathrm{Tr}(B_0 B_1^2)$, and our $M = 2$ ($\mathbb{F}_2^{14}$) lift achieves **100%** of this universal cubic ceiling.

![Universal M-Part Cubic Ceiling and 488-Bit CRT Verification](assets/02_tao_89e_universal_ceiling_and_crt.svg)

---

## 2. Constant `[111a]` (Maximum Planar Triangulations): Twin-$K_{44}$ Zero-Float Improved Bound

Constant `[111a]` asks for the asymptotic exponential base $C_{111} = \limsup_{n \to \infty} (\max_{|P|=n} \mathrm{tr}(P))^{1/n}$ of triangulations of $n$ planar points. Scaling the Rutschmann–Wettstein (JACM 2023) twin Koch-tree hierarchy to **Twin-$K_{44}$** ($m = 2^{44}$ edges) establishes:

$$C_{111} \;>\; \frac{9{,}083{,}096{,}553}{1{,}000{,}000{,}000} = 9.083096553 \qquad (\text{11-digit lower bound } 9.08309655349),$$

strictly beating both `[RW2023]` ($9.083095$, Twin-$K_{21}$) and live Dec-25 `[Tir2026-111a]` ($9.0830965$, Twin-$K_{32}$), verified by a 6-stage self-AST zero-float verifier rejecting **10/10** planted-error negative controls.

![Terence Tao 111a Twin-K_44 Triangulations Improved Bound](assets/03_tao_111a_twink44_triangulations.svg)

---

## 3. Repository Contents & Reproducible Verification

| Path | Description |
|---|---|
| `paper/PAPER_TAO_89E_AND_111A.pdf` | Publication-typeset PDF preprint with equations and vector diagrams |
| `docs/` | Interactive mathematical paper website (GitHub Pages) |
| `paper/PAPER_TAO_89E_AND_111A.md` | Complete technical manuscript covering `[89e]` lift, Universal $M$-Part Ceiling Theorem, & `[111a]` Twin-$K_{44}$ |
| `89e/WORLD_RECORD_c89e_16384_p0p1_s1000.txt` & `WORLD_RECORD_tao_89e_16384.json` | Exact `s = 1000` integer $\mathbb{F}_2^{14}$ graphon witness & certificate (`1,821.8×` improved upper bound) |
| `89e/verify_world_record_tao_89e_16384.py` | Standalone zero-float stdlib Python verifier (reproducible in seconds) |
| `111a/WORLD_RECORD_tao_111a.json` & `verify_world_record_tao_111a.py` | Exact Twin-$K_{44}$ certificate & 6-stage self-AST zero-float verifier (`10/10` negative controls) |
| `assets/*.svg` | Publication diagrams illustrating every construction step & verification stage |
| `timestamps/` | FreeTSA RFC 3161 cryptographic priority timestamp (`MANIFEST_SHA256.txt`, `.tsq`, `.tsr`, `cacert.pem`, `tsa.crt`) |

```bash
# Verify SHA-256 checksums, RFC 3161 timestamp, and all zero-float Python verifiers:
sha256sum -c SHA256SUMS.txt
openssl ts -verify -in timestamps/MANIFEST_SHA256.tsr -data timestamps/MANIFEST_SHA256.txt -CAfile timestamps/cacert.pem -untrusted timestamps/tsa.crt
bash verify_all.sh
```

---

## 4. Citation & References

See [`CITATION.cff`](CITATION.cff) or use the BibTeX entry below:

```bibtex
@misc{larkin2026taorecords,
  author       = {Sean Larkin},
  title        = {Zero-Float Improved Bounds on Terence Tao's optimizationproblems: [89e] K\_8 Ramsey Multiplicity and [111a] Maximum Planar Triangulations},
  year         = {2026},
  month        = dec,
  howpublished = {GitHub repository},
  url          = {https://github.com/TheLarkInn/tao-ramsey-k8-and-triangulations-records}
}
```

### Literature References
1. Tao, T., et al. (2025–2026). *Optimization Problems Catalog (`teorth/optimizationproblems`)* — Constants `[89e]` & `[111a]`. `https://github.com/teorth/optimizationproblems`.
2. Bus2026 (2026). *Weighted $\mathbb{F}_2^{13}$ Cayley Graphon Bound for $K_8$ Ramsey Multiplicity (`[89e]`)*.
3. Rutschmann, D., & Wettstein, M. (2023). *Chains, Koch Chains, and Point Sets with Many Triangulations (`[RW2023]`)*, J. ACM 70(3), `arXiv:2203.07584`. Journal of the ACM (JACM).
4. Tir2026-111a (Dec 25, 2026). *Twin-$K_{32}$ Lower Bound for Planar Triangulations (`[111a]`)*.
5. Thomason, A. (1989). *A disproof of a conjecture of Erdős in Ramsey theory*. J. London Math. Soc., 39(2), 246–255.
