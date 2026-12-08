# Price change tracker — local HDM dashboard

Run the US/UK tracker on your own computer. The Python server reads the existing HDM reporting tables through your own Kyuubi/Site-IAM connection. It does not create, refresh, or write warehouse tables.

This repository contains application source and the existing US Impact analysis slide assets. It contains **no HDM data exports, ODBC configuration, login credentials, access tokens, or Python environments**. The separately hosted static dashboard is not the data source for this application.

## Requirements

- Git and Python **3.10 or newer**. macOS is the current local target; Linux requires an approved compatible ODBC installation. Native Windows is not tested.
- The approved Hermes/Kyuubi ODBC driver and its driver manager, installed using your team's internal setup process. Installing `pyodbc` alone does not install these.
- Your own Kyuubi DSN, normally named `HermesDB`, configured with the approved Site-IAM authentication. Do not copy another person's authentication files.
- Required corporate network/VPN connectivity and your own read permissions for the reporting tables listed below. Repository access does not grant HDM access.
- Port 8090 available. The driver may use a separate authentication callback port; follow its approved setup instructions.

## First-time setup

Clone anywhere on your computer; paths containing spaces are supported:

```sh
git clone https://github.com/akumodi/price-change-tracker-source.git
cd price-change-tracker-source
sh dashboard/setup-local.sh
```

The setup script creates `dashboard/.venv` and installs the pinned Python dependency from `dashboard/requirements.txt`. It uses your configured pip package index. It does not change ODBC settings, install the proprietary driver, log you in, or query HDM.

Configure your own approved Kyuubi driver and DSN if you have not already done so, then check the local prerequisites:

```sh
sh dashboard/run-local.sh --check
```

This checks Python, the `pyodbc` import and whether the selected DSN is registered. It does not test authentication or HDM permissions.

Start the dashboard:

```sh
sh dashboard/run-local.sh
```

Open **http://localhost:8090**. Keep the terminal open. The dashboard automatically requests the last completed calendar month; complete your own Site-IAM sign-in if prompted. Use **Load from HDM** to retry after authentication. Stop with **Ctrl+C**.

There is no username-specific filesystem path to edit. The launcher changes to its own directory and uses your `$HOME` for the default ODBC file.

## Already have a working Hermes Python environment?

You can skip `setup-local.sh` if the existing environment uses Python 3.10+ and has the required `pyodbc` dependency. Older Hermes environments may still run the legacy local app, but are not the supported fresh-install setup:

```sh
HDM_PYTHON="$HOME/hermes-sql/.venv/bin/python" sh dashboard/run-local.sh
```

Python selection order is: explicit `HDM_PYTHON`, this checkout's `dashboard/.venv/bin/python`, then `$HOME/hermes-sql/.venv/bin/python`.

For a different approved DSN/configuration:

```sh
HDM_PYTHON="$HOME/path/to/venv/bin/python" \
HDM_DSN="YourApprovedDSN" \
ODBCINI="$HOME/path/to/odbc.ini" \
PORT=8090 \
sh dashboard/run-local.sh
```

| Setting | Default | Purpose |
|---|---|---|
| `HDM_PYTHON` | Local `.venv`, then existing Hermes environment | Python executable; not a credentials setting |
| `HDM_DSN` | `HermesDB` | Your local approved DSN name |
| `ODBCINI` | `$HOME/.odbc.ini` | Your local ODBC configuration file |
| `PORT` | `8090` | Local dashboard HTTP port |
| `PYTHON` | `python3` | Python used by `setup-local.sh` to create the environment |

Keep configuration and credentials outside the repository. The server binds to **127.0.0.1**, not the public network. No GitHub token is needed to run it.

## Views and data sources

- **Metrics trends:** live sales, listings and variable-FVF revenue from the selected site's HDMs. Daily data is grouped into Sunday–Saturday weeks in the browser. Boundary weeks include only selected dates. LY uses the same calendar dates one year earlier.
- **Impact analysis:** the existing US slide deck is included as presentation content, not queried data. UK shows “Update the UK deck”. Metric filters do not alter slide values.
- **TR Monitor:** reads the selected site's stored weekly modeled FVF table. It does not reprice transactions or rebuild the model. Existing Monday–Sunday output is identified as legacy until the warehouse owner rebuilds it on Sunday–Saturday weeks.
- **Launch validation:** illustrative PC1/PC2 sample layout. Upload is disabled; displayed sample rates are not HDM values.
- **Explore demo:** an explicitly labeled synthetic mode for checking the UI. Live connection errors do not automatically load demo data.

### Required HDM access

The application uses fixed server-side schemas and table names. Changing the local DSN changes the authenticated connection, not the dashboard's reporting-table configuration.

| View | US (`P_US_UK_PriceChange_T`) | UK (`P_UK_PriceChange_T`) |
|---|---|---|
| Sales | `us_price_change_tracker_trxn_daily_v004` | `uk_price_change_tracker_trxn_daily_v001` |
| Listings | `us_price_change_tracker_listing_date_base_v004` | `uk_price_change_tracker_listing_date_base_v001` |
| Revenue | `us_price_change_tracker_rvnu_daily_v002` | `uk_price_change_tracker_rvnu_daily_v001` |
| Revenue publication checks | `us_price_change_tracker_revenue_qc_baseline_v002` | `uk_price_change_tracker_revenue_qc_baseline_v001` |
| Metrics publication checks | — | `uk_price_change_tracker_qc_run_status_v001` |
| TR Monitor | `us_weekly_modeled_fvf_candidate_v001` | `uk_weekly_modeled_fvf_candidate_v001` |

The US metrics v005 build retains the v004 sales/listing table names. The warehouse owner maintains the HDMs; teammates only need read access. Do not run a build SQL script to install this dashboard.

Legacy compatibility modules for earlier pricing endpoints remain in the source; the current TR Monitor uses `/api/pricing-model`. The old standalone modeled HTML is replaced with a data-free link to the live dashboard.

## Updating your checkout

```sh
# Stop the dashboard with Ctrl+C first.
git pull --ff-only
sh dashboard/setup-local.sh
sh dashboard/run-local.sh
```

Refresh the browser after restarting. Every user runs their own server and authenticated HDM session; stopping one person's server does not affect anyone else.

## Troubleshooting

| Symptom | What to check |
|---|---|
| Python environment not found | Run `setup-local.sh` or provide `HDM_PYTHON`. |
| Cannot load `pyodbc` / driver library error | Install the approved ODBC driver/driver manager and match its architecture to Python; then install `requirements.txt`. |
| DSN not found | Check `HDM_DSN`, `ODBCINI` and your approved driver registration. `--check` never prints the configuration contents. |
| Site-IAM or connection failure | Connect to the required network, complete your own sign-in, and retry **Load from HDM**. |
| Permission denied | Request read access to the relevant tables from their owner. The GitHub repository cannot grant that access. |
| Revenue marked incomplete / BUILDING | The revenue publication checks have not passed. The warehouse owner must finish or repair the build; a browser refresh cannot fix it. Sales/listings may still be available. |
| No rows or missing dates | Check the selected site, dates, filters and warehouse coverage. Missing data is not replaced with zeros. |
| Address already in use | Stop the other instance, or run `PORT=8091 sh dashboard/run-local.sh` and open `http://localhost:8091`. |
| UK deck missing / Launch upload disabled | These are the current intentional view states, not installation failures. |

A basic server-only health check is available at `http://localhost:8090/healthz`. It does **not** prove that your HDM connection works.

## Source layout and verification

`dashboard/server.py` is the local HTTP server; `app.js`, `metrics.js` and view scripts render the interface; `pricing_model_api.py` and `uk_revenue.py` handle model/publication validation. `hosted_api.py` is a compatibility module used by contract tests; it is not the local entry point and this repository does not deploy a hosted API.

Optional tests (Python standard library; Node.js 18+ for JavaScript tests):

```sh
python3 -m unittest discover -s dashboard/tests -p 'test_*.py'
node --test dashboard/tests/*.test.js
```

Tests use synthetic fixtures and do not connect to HDM. Passing them does not certify source business data or grant warehouse access. Dependencies remain pinned in `dashboard/requirements.txt`.
