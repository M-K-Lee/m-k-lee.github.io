#!/usr/bin/env python3
"""Convert the Rayleigh-Benard HDF5 statistics into the ASCII profile files in data/rbc/.

Usage (from the repository root):
    python3 tools/convert_rbc_profiles.py /path/to/rb_convection

Reads  <src>/spectra/spectra_summary_<case>.h5  (midplane-folded one-point profiles, lower half,
       with <name>_uncertainty = 1-sigma ARSEL standard error of the time mean for every quantity)
       <src>/stats/budget_summary_and_uncertainty_<case>.h5  (only for the uncertainty of the budget residual)
Writes data/rbc/<case>/HL_RBC_<case>_<kind>_{prof,stdev}.txt
Values are copied unchanged; only z+ = z/delta_theta is added.
"""
import pathlib, sys
import h5py
import numpy as np

# Table 1 of Haque & Lee (2026)
CASES = {
    "1E5M": dict(Ra="1e5", Gamma=3.9,  N=64,   Nz=96,  Nu=4.33,  dth=1.16e-1),
    "1E5L": dict(Ra="1e5", Gamma=31.4, N=512,  Nz=96,  Nu=4.34,  dth=1.15e-1),
    "6E6S": dict(Ra="6e6", Gamma=1.0,  N=48,   Nz=256, Nu=14.94, dth=3.35e-2),
    "6E6M": dict(Ra="6e6", Gamma=3.9,  N=192,  Nz=256, Nu=13.59, dth=3.68e-2),
    "6E6L": dict(Ra="6e6", Gamma=15.7, N=768,  Nz=256, Nu=13.62, dth=3.67e-2),
    "4E8S": dict(Ra="4e8", Gamma=1.0,  N=128,  Nz=512, Nu=48.53, dth=1.03e-2),
    "4E8M": dict(Ra="4e8", Gamma=3.9,  N=512,  Nz=512, Nu=46.31, dth=1.08e-2),
    "4E8L": dict(Ra="4e8", Gamma=15.7, N=2048, Nz=512, Nu=46.37, dth=1.08e-2),
}
BUDGETS = {  # variable -> (description, [(hdf5 suffix, column name)])
    "wt": ("vertical turbulent heat flux <w'theta'>", [
        ("P_therm", "P_buoyancy"), ("P_mom", "P_mean_gradient"), ("T_inhomo", "T_vertical"), ("T_homo", "T_interscale"),
        ("PI_D", "Pressure_Transport"), ("PI_S", "Pressure_Strain"), ("D_mom", "D_viscous"), ("D_therm", "D_thermal"),
        ("E_mom", "Dissipation_viscous"), ("E_therm", "Dissipation_thermal"), ("budget", "Balance")]),
    "tt": ("temperature variance <theta'theta'>", [
        ("P", "Production"), ("T_inhomo", "T_vertical"), ("T_homo", "T_interscale"), ("D", "Diffusion"), ("E", "Dissipation"), ("budget", "Balance")]),
    "uu": ("horizontal velocity variance <u'u'>", [
        ("T_inhomo", "T_vertical"), ("T_homo", "T_interscale"), ("PI_S", "Pressure_Strain"), ("D", "Diffusion"), ("E", "Dissipation"), ("budget", "Balance")]),
    "vv": ("horizontal velocity variance <v'v'>", [
        ("T_inhomo", "T_vertical"), ("T_homo", "T_interscale"), ("PI_S", "Pressure_Strain"), ("D", "Diffusion"), ("E", "Dissipation"), ("budget", "Balance")]),
    "ww": ("vertical velocity variance <w'w'>", [
        ("P", "Production"), ("T_inhomo", "T_vertical"), ("T_homo", "T_interscale"), ("PI_D", "Pressure_Transport"), ("PI_S", "Pressure_Strain"),
        ("D", "Diffusion"), ("E", "Dissipation"), ("budget", "Balance")]),
}
MEAN = [("Theta_mean", "Theta"), ("dThetadz_mean", "dTheta/dz")]
FLUC = [("tt", "theta'theta'"), ("uu", "u'u'"), ("vv", "v'v'"), ("ww", "w'w'"), ("wt", "w'theta'"), ("pp", "p'p'"), ("tp", "theta'p'"), ("wp", "w'p'")]


def header(fname, desc, case, c, extra, cols):
    L = [f"Filename : {fname}", "", f"Description : {desc}", "",
         "The data in this file was extracted from a direct numerical simulation",
         "of turbulent Rayleigh-Benard convection between two no-slip isothermal plates,",
         "periodic in the two horizontal directions. The file is available at",
         "https://m-k-lee.github.io, where it will be updated as necessary.", "",
         "When publishing results using this data, the following paper should be",
         "cited as the source:", "",
         "   Md. Jariful Haque and Myoungkyu Lee,",
         "   Spectral dynamics of turbulent heat flux in plane Rayleigh-Benard convection,",
         "   2026, Journal of Fluid Mechanics, vol. 1046, A22", "",
         "The paper can be found at https://doi.org/10.1017/jfm.2026.12213", "",
         "Contact M.K. Lee (leemk@uh.edu) for questions.", "",
         "The parameters defining the simulation from which this data were extracted are:", "",
         f" Case                         {case}",
         f" Rayleigh number         Ra = {c['Ra']}",
         " Prandtl number          Pr = 1",
         f" Aspect ratio      Gamma=L/H = {c['Gamma']}",
         f" Grid (each horizontal)   N = {c['N']}",
         f" Grid (vertical)         Nz = {c['Nz']}",
         f" Nusselt number          Nu = {c['Nu']}",
         f" Thermal BL thickness delta_theta/H = {c['dth']:.3e}", "",
         "Normalization: lengths by the plate distance H, temperature by the plate temperature",
         "difference, velocity by the free-fall velocity sqrt(g beta Delta_T H), time by H over that velocity.",
         "z/H is the distance from the bottom (hot) plate; z^+ = z/delta_theta.", ""] + extra + ["", "-----------End of header---------"]
    out = "".join("% " + l + "\n" if l else "% \n" for l in L)
    out += "%" + "".join(f"{n:>25s}" for n in cols) + "\n"
    out += "%" + "-" * (25 * len(cols)) + "\n"
    return out


def write(path, head, columns):
    with open(path, "w") as f:
        f.write(head)
        for row in zip(*columns):
            f.write(" " + "".join(f"{v:25.15e}" for v in row) + "\n")


def main(src):
    src = pathlib.Path(src)
    n = 0
    for case, c in CASES.items():
        out = pathlib.Path("data/rbc") / case
        out.mkdir(parents=True, exist_ok=True)
        with h5py.File(src / "spectra" / f"spectra_summary_{case}.h5", "r") as f:
            z = f["z_loc"][()]  # distance from the bottom plate, lower half (midplane-folded)
            assert z[0] == 0 and z[-1] < 0.5 and np.all(np.diff(z) > 0), case
            zp = z / c["dth"]
            nt = int(f.attrs["Number_of_snapshots"])
            t0, t1 = float(f.attrs["first_time"]), float(f.attrs["last_time"])
            nu_unc = float(f["dThetadz_mean_uncertainty"][0])
            sample = [f"Statistics from {nt} snapshots, t = {t0:g} to {t1:g} (free-fall time units),",
                      "each folded about the mid-plane before averaging. The lower half (0 <= z/H < 0.5) is listed.",
                      f"Estimated uncertainty of Nu (1 sigma): +-{nu_unc:.2e}."]
            sd_note = lambda base: ["Estimated uncertainty due to finite statistical sample, expressed as the standard deviation",
                                    f"(1 sigma) of the time mean, for the data in {base}_prof.txt",
                                    "(ARSEL method of Oliver et al., Phys. Fluids 26, 035101, 2014)."]

            # The residual (Balance) is not stored in the spectra summary: its mean is the sum of the
            # terms minus the dissipation, and its uncertainty comes from the stats file (same snapshots).
            with h5py.File(src / "stats" / f"budget_summary_and_uncertainty_{case}.h5", "r") as g:
                nh = len(g["z"]) // 2
                assert np.allclose(g["z"][:nh] + 0.5, z, atol=1e-12), case
                bal_sd = {v: g[f"uncertainty/{v}_budget"][:nh] for v in BUDGETS}
                bal_ref = {v: g[f"mean/{v}_budget"][:nh] for v in BUDGETS}

            def get(k, sd=False):
                var, _, term = k.partition("_")
                if term == "budget":
                    if sd:
                        return bal_sd[var]
                    terms = [t for t, _ in BUDGETS[var][1] if t != "budget"]
                    b = sum((-1 if t.startswith("E") else 1) * f[f"{var}_{t}"][()] for t in terms)
                    assert np.max(np.abs(b - bal_ref[var])) <= 1e-8 * np.max(np.abs(bal_ref[var])), (case, var)
                    return b
                return f[k + ("_uncertainty" if sd else "")][()]

            def pair(base, desc, extra, cols, keys):
                write(out / f"{base}_prof.txt", header(f"{base}_prof.txt", desc, case, c, extra + sample, cols),
                      [z, zp] + [get(k) for k in keys])
                write(out / f"{base}_stdev.txt", header(f"{base}_stdev.txt", "Uncertainty of: " + desc, case, c, sd_note(base), cols),
                      [z, zp] + [get(k, True) for k in keys])
                return 2

            for var, (desc, terms) in BUDGETS.items():
                n += pair(f"HL_RBC_{case}_budget_{var}", f"Budget profiles of {desc}",
                          [f"Terms in the transport equation of the {desc}, as defined in the paper.",
                           "Dissipation columns are listed as positive numbers: Balance = (sum of the other terms) - (dissipation).",
                           "T_vertical: turbulent transport in z; T_interscale: inter-scale transfer in the horizontal directions."],
                          ["z/H", "z^+"] + [name for _, name in terms], [f"{var}_{k}" for k, _ in terms])
            for kind, items, desc in [("mean", MEAN, "Mean temperature profile"),
                                      ("fluc", FLUC, "(Co)variances of temperature, velocity and pressure fluctuations")]:
                n += pair(f"HL_RBC_{case}_{kind}", desc, [], ["z/H", "z^+"] + [name for _, name in items], [k for k, _ in items])
    print(f"Wrote {n} files to data/rbc/")


if __name__ == "__main__":
    main(sys.argv[1])
