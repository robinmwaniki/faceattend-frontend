import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ApiError,
  type AuthResponse,
  type Department,
  type Employee,
  type EmployeeWrite,
  type Page,
  login,
  logout,
  listDepartments,
  listEmployees,
  saveDepartment,
  saveEmployee,
  setDepartmentActive,
  setEmployeeActive,
} from "../lib/adminApi";

type Section = "employees" | "departments";

function localToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((value) => value.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function newEmployeeDraft(): EmployeeWrite {
  return {
    employeeNumber: "",
    firstName: "",
    lastName: "",
    workEmail: "",
    phone: "",
    departmentId: "",
    userAccountId: null,
    hireDate: localToday(),
  };
}

export function AdminPortal() {
  const [session, setSession] = useState<AuthResponse | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [section, setSection] = useState<Section>("employees");
  const [employeePage, setEmployeePage] = useState<Page<Employee> | null>(null);
  const [departmentPage, setDepartmentPage] = useState<Page<Department> | null>(null);
  const [page, setPage] = useState(0);
  const [departmentPageIndex, setDepartmentPageIndex] = useState(0);
  const [departmentFormOpen, setDepartmentFormOpen] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [employeeDraft, setEmployeeDraft] = useState<EmployeeWrite | null>(null);
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | undefined>();
  const [departmentDraft, setDepartmentDraft] = useState({ code: "", name: "" });
  const [editingDepartmentId, setEditingDepartmentId] = useState<string | undefined>();

  const authorized = Boolean(
    session?.roles.some((role) => role === "SUPER_ADMIN" || role === "HR_MANAGER"),
  );

  function handleRequestError(cause: unknown, fallback: string) {
    if (cause instanceof ApiError && cause.status === 401) {
      setSession(null);
      setEmployeePage(null);
      setDepartmentPage(null);
      setEmployeeDraft(null);
      setDepartmentFormOpen(false);
      setError("Your session has expired. Sign in again.");
      return;
    }
    setError(cause instanceof Error ? cause.message : fallback);
  }

  async function refresh() {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      const [departments, employees] = await Promise.all([
        listDepartments(session.accessToken, departmentPageIndex),
        listEmployees(
          session.accessToken,
          page,
          departmentFilter || undefined,
        ),
      ]);
      setDepartmentPage(departments);
      setEmployeePage(employees);
    } catch (cause) {
      handleRequestError(cause, "Unable to load HR records.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (session && authorized) void refresh();
    // refresh is intentionally driven by the session and server-side filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.accessToken, authorized, page, departmentFilter, departmentPageIndex]);

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return employeePage?.content ?? [];
    return (employeePage?.content ?? []).filter((employee) =>
      [
        employee.employeeNumber,
        employee.firstName,
        employee.lastName,
        employee.workEmail ?? "",
        employee.departmentName,
      ].some((value) => value.toLocaleLowerCase().includes(query)),
    );
  }, [employeePage, search]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const next = await login(username.trim(), password);
      if (!next.roles.some((role) => role === "SUPER_ADMIN" || role === "HR_MANAGER")) {
        setPassword("");
        setError("This account does not have permission to access HR administration.");
        return;
      }
      setSession(next);
      setPassword("");
      setPage(0);
    } catch (cause) {
      setPassword("");
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    if (session) {
      try {
        await logout(session.accessToken);
      } catch {
        // Local session is cleared even if the network is unavailable.
      }
    }
    setSession(null);
    setEmployeePage(null);
    setDepartmentPage(null);
    setNotice("");
    setError("");
  }

  async function submitDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      await saveDepartment(session.accessToken, departmentDraft, editingDepartmentId);
      setDepartmentDraft({ code: "", name: "" });
      setEditingDepartmentId(undefined);
      setDepartmentFormOpen(false);
      setNotice(editingDepartmentId ? "Department updated." : "Department created.");
      await refresh();
    } catch (cause) {
      handleRequestError(cause, "Unable to save department.");
    } finally {
      setBusy(false);
    }
  }

  async function submitEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !employeeDraft) return;
    setBusy(true);
    setError("");
    try {
      await saveEmployee(
        session.accessToken,
        {
          ...employeeDraft,
          workEmail: employeeDraft.workEmail?.trim() || null,
          phone: employeeDraft.phone?.trim() || null,
        },
        editingEmployeeId,
      );
      setEmployeeDraft(null);
      setEditingEmployeeId(undefined);
      setNotice(editingEmployeeId ? "Employee updated." : "Employee created.");
      await refresh();
    } catch (cause) {
      handleRequestError(cause, "Unable to save employee.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleDepartment(department: Department) {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      await setDepartmentActive(session.accessToken, department.id, !department.active);
      setNotice(department.active ? "Department deactivated." : "Department reactivated.");
      await refresh();
    } catch (cause) {
      handleRequestError(cause, "Unable to update department.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleEmployee(employee: Employee) {
    if (!session) return;
    const active = !employee.active;
    if (employee.employmentStatus === "TERMINATED") return;
    setBusy(true);
    setError("");
    try {
      await setEmployeeActive(session.accessToken, employee.id, active);
      setNotice(active ? "Employee reactivated." : "Employee deactivated.");
      await refresh();
    } catch (cause) {
      handleRequestError(cause, "Unable to update employee status.");
    } finally {
      setBusy(false);
    }
  }

  if (!session) {
    return (
      <main className="admin-shell admin-login-shell">
        <header className="admin-topbar">
          <a className="brand" href="/" aria-label="FaceAttend kiosk home">
            <span className="brand-mark" aria-hidden="true">F</span>
            <span>FaceAttend</span>
          </a>
          <span className="admin-topbar-label">HR ADMINISTRATION</span>
        </header>
        <section className="admin-login-card" aria-labelledby="admin-login-title">
          <p className="admin-eyebrow">SECURE ADMINISTRATOR ACCESS</p>
          <h1 id="admin-login-title">Sign in to FaceAttend</h1>
          <p>Use your authorized HR Manager or Super Admin account.</p>
          {error && (
        <div className="admin-alert" role="alert">
          {error}
          {session && (
            <button type="button" className="button-secondary" onClick={() => void refresh()} disabled={busy}>
              Retry
            </button>
          )}
        </div>
      )}
          <form onSubmit={handleLogin} className="admin-form">
            <label>
              Username
              <input
                autoComplete="username"
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <button type="submit" disabled={busy || !username.trim() || !password}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <p className="admin-login-footnote">
            Access is checked by the backend. This browser session is held in memory only.
          </p>
        </section>
      </main>
    );
  }

  if (!authorized) {
    return (
      <main className="admin-shell">
        <div className="admin-alert" role="alert">
          This account is not authorized to use HR administration.
        </div>
        <button type="button" onClick={() => void handleLogout()}>Sign out</button>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <a className="brand" href="/" aria-label="FaceAttend kiosk home">
          <span className="brand-mark" aria-hidden="true">F</span>
          <span>FaceAttend</span>
        </a>
        <div className="admin-user">
          <a className="button-text" href="/admin/dashboard">Attendance dashboard</a>
          <span>{session.username} · {session.roles.join(", ")}</span>
          <button type="button" className="button-secondary" onClick={() => void handleLogout()}>
            Sign out
          </button>
        </div>
      </header>

      <section className="admin-heading">
        <p className="admin-eyebrow">PEOPLE OPERATIONS</p>
        <h1>HR administration</h1>
        <p>Manage employee records and department access. Changes are validated and audited by the backend.</p>
      </section>

      <nav className="admin-tabs" aria-label="HR administration sections">
        <button
          type="button"
          className={section === "employees" ? "is-active" : ""}
          aria-current={section === "employees" ? "page" : undefined}
          onClick={() => { setSection("employees"); setError(""); setNotice(""); }}
        >
          Employees
        </button>
        <button
          type="button"
          className={section === "departments" ? "is-active" : ""}
          aria-current={section === "departments" ? "page" : undefined}
          onClick={() => { setSection("departments"); setError(""); setNotice(""); }}
        >
          Departments
        </button>
      </nav>

      {error && (
        <div className="admin-alert" role="alert">
          {error}
          {session && (
            <button type="button" className="button-secondary" onClick={() => void refresh()} disabled={busy}>
              Retry
            </button>
          )}
        </div>
      )}
      {notice && <div className="admin-notice" role="status">{notice}</div>}

      {section === "employees" && (
        <section className="admin-card" aria-labelledby="employees-title" aria-busy={busy}>
          <div className="admin-card-heading">
            <div>
              <p className="admin-eyebrow">WORKFORCE DIRECTORY</p>
              <h2 id="employees-title">Employees</h2>
            </div>
            <button type="button" onClick={() => { setEmployeeDraft(newEmployeeDraft()); setEditingEmployeeId(undefined); }}>
              Add employee
            </button>
          </div>
          <div className="admin-filters">
            <label>
              Search this page
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, number, email…" />
            </label>
            <label>
              Department
              <select
                value={departmentFilter}
                onChange={(event) => { setDepartmentFilter(event.target.value); setPage(0); }}
              >
                <option value="">All departments</option>
                {(departmentPage?.content ?? []).filter((department) => department.active).map((department) => (
                  <option key={department.id} value={department.id}>{department.name}</option>
                ))}
              </select>
            </label>
          </div>
          {employeeDraft && (
            <form className="admin-form admin-record-form" onSubmit={(event) => void submitEmployee(event)}>
              <h3>{editingEmployeeId ? "Edit employee" : "New employee"}</h3>
              <div className="admin-form-grid">
                <label>Employee number<input required maxLength={50} value={employeeDraft.employeeNumber} onChange={(e) => setEmployeeDraft({ ...employeeDraft, employeeNumber: e.target.value })} /></label>
                <label>First name<input required maxLength={100} value={employeeDraft.firstName} onChange={(e) => setEmployeeDraft({ ...employeeDraft, firstName: e.target.value })} /></label>
                <label>Last name<input required maxLength={100} value={employeeDraft.lastName} onChange={(e) => setEmployeeDraft({ ...employeeDraft, lastName: e.target.value })} /></label>
                <label>Work email<input type="email" maxLength={254} value={employeeDraft.workEmail ?? ""} onChange={(e) => setEmployeeDraft({ ...employeeDraft, workEmail: e.target.value })} /></label>
                <label>Phone<input maxLength={30} value={employeeDraft.phone ?? ""} onChange={(e) => setEmployeeDraft({ ...employeeDraft, phone: e.target.value })} /></label>
                <label>Department<select required value={employeeDraft.departmentId} onChange={(e) => setEmployeeDraft({ ...employeeDraft, departmentId: e.target.value })}><option value="">Select department</option>{(departmentPage?.content ?? []).filter((d) => d.active).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
                <label>Hire date<input type="date" required value={employeeDraft.hireDate} onChange={(e) => setEmployeeDraft({ ...employeeDraft, hireDate: e.target.value })} /></label>
              </div>
              <div className="admin-form-actions">
                <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save employee"}</button>
                <button type="button" className="button-secondary" onClick={() => setEmployeeDraft(null)}>Cancel</button>
              </div>
            </form>
          )}
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th scope="col">Employee</th><th scope="col">Department</th><th scope="col">Status</th><th scope="col">Work email</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {filteredEmployees.map((employee) => (
                  <tr key={employee.id}>
                    <td><strong>{employee.firstName} {employee.lastName}</strong><small>{employee.employeeNumber}</small></td>
                    <td>{employee.departmentName}</td>
                    <td><span className={`status-pill ${employee.active ? "status-pill--active" : "status-pill--inactive"}`}>{employee.active ? employee.employmentStatus.replaceAll("_", " ") : "DEACTIVATED"}</span></td>
                    <td>{employee.workEmail || "—"}</td>
                    <td className="admin-actions">
                      <button type="button" className="button-text" onClick={() => { setEditingEmployeeId(employee.id); setEmployeeDraft({ employeeNumber: employee.employeeNumber, firstName: employee.firstName, lastName: employee.lastName, workEmail: employee.workEmail, phone: employee.phone, departmentId: employee.departmentId, userAccountId: employee.userAccountId, hireDate: employee.hireDate }); }}>Edit</button>
                      {employee.employmentStatus !== "TERMINATED" && (
                        <button type="button" className="button-text" disabled={busy} onClick={() => void toggleEmployee(employee)}>
                          {employee.active ? "Deactivate" : "Reactivate"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredEmployees.length === 0 && <tr><td colSpan={5} className="admin-empty" role="status" aria-live="polite">{busy ? "Loading records…" : "No employees found on this page."}</td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination page={employeePage} onChange={setPage} />
        </section>
      )}

      {section === "departments" && (
        <section className="admin-card" aria-labelledby="departments-title" aria-busy={busy}>
          <div className="admin-card-heading">
            <div><p className="admin-eyebrow">ORGANIZATION STRUCTURE</p><h2 id="departments-title">Departments</h2></div>
            <button type="button" onClick={() => { setEditingDepartmentId(undefined); setDepartmentDraft({ code: "", name: "" }); setDepartmentFormOpen(true); }}>
              Add department
            </button>
          </div>
          {departmentFormOpen && (
            <form className="admin-form admin-record-form" onSubmit={(event) => void submitDepartment(event)}>
              <h3>{editingDepartmentId ? "Edit department" : "New department"}</h3>
              <div className="admin-form-grid">
                <label>Department code<input required maxLength={50} value={departmentDraft.code} onChange={(e) => setDepartmentDraft({ ...departmentDraft, code: e.target.value })} /></label>
                <label>Department name<input required maxLength={150} value={departmentDraft.name} onChange={(e) => setDepartmentDraft({ ...departmentDraft, name: e.target.value })} /></label>
              </div>
              <div className="admin-form-actions">
                <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save department"}</button>
                <button type="button" className="button-secondary" onClick={() => { setEditingDepartmentId(undefined); setDepartmentDraft({ code: "", name: "" }); setDepartmentFormOpen(false); }}>Cancel</button>
              </div>
            </form>
          )}
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th scope="col">Code</th><th scope="col">Department</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {(departmentPage?.content ?? []).map((department) => (
                  <tr key={department.id}>
                    <td><strong>{department.code}</strong></td>
                    <td>{department.name}</td>
                    <td><span className={`status-pill ${department.active ? "status-pill--active" : "status-pill--inactive"}`}>{department.active ? "ACTIVE" : "INACTIVE"}</span></td>
                    <td className="admin-actions">
                      <button type="button" className="button-text" onClick={() => { setEditingDepartmentId(department.id); setDepartmentDraft({ code: department.code, name: department.name }); setDepartmentFormOpen(true); }}>Edit</button>
                      <button type="button" className="button-text" disabled={busy} onClick={() => void toggleDepartment(department)}>
                        {department.active ? "Deactivate" : "Reactivate"}
                      </button>
                    </td>
                  </tr>
                ))}
                {(departmentPage?.content ?? []).length === 0 && <tr><td colSpan={4} className="admin-empty" role="status" aria-live="polite">{busy ? "Loading records…" : "No departments found."}</td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination page={departmentPage} onChange={setDepartmentPageIndex} />
        </section>
      )}
      <footer className="admin-footer">FaceAttend · HR administration · All changes are enforced and audited by the backend.</footer>
    </main>
  );
}

function Pagination<T>({ page, onChange }: { page: Page<T> | null; onChange: (page: number) => void }) {
  if (!page || page.totalPages <= 1) return null;
  return (
    <div className="admin-pagination">
      <span>Page {page.page + 1} of {page.totalPages} · {page.totalElements} records</span>
      <div>
        <button type="button" className="button-secondary" disabled={page.page === 0} onClick={() => onChange(page.page - 1)}>Previous</button>
        <button type="button" className="button-secondary" disabled={page.page + 1 >= page.totalPages} onClick={() => onChange(page.page + 1)}>Next</button>
      </div>
    </div>
  );
}
