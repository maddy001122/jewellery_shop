import { Routes, Route, Link } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AppShell } from './components/TopNav.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { Button } from './components/Button.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import POS from './pages/POS.jsx';
import Invoices from './pages/Invoices.jsx';
import Items from './pages/Items.jsx';
import Inventory from './pages/Inventory.jsx';
import BarcodeManagement from './pages/BarcodeManagement.jsx';
import MetalRates from './pages/MetalRates.jsx';
import Customers from './pages/Customers.jsx';
import Suppliers from './pages/Suppliers.jsx';
import Purchases from './pages/Purchases.jsx';
import OldGoldExchange from './pages/OldGoldExchange.jsx';
import Manufacturing from './pages/Manufacturing.jsx';
import Returns from './pages/Returns.jsx';
import Repairs from './pages/Repairs.jsx';
import CashSession from './pages/CashSession.jsx';
import StockVerification from './pages/StockVerification.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';
import Users from './pages/Users.jsx';
import AuditLog from './pages/AuditLog.jsx';

function Protected({ children, compact = false }) {
  return (
    <ProtectedRoute>
      <AppShell compact={compact}>{children}</AppShell>
    </ProtectedRoute>
  );
}

function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="font-display text-5xl font-bold text-gold">404</div>
      <h2 className="mt-2 text-lg font-semibold text-ink">Page not found</h2>
      <p className="mt-1 text-sm text-ink-soft">The page you are looking for does not exist or was moved.</p>
      <Link to="/" className="mt-4">
        <Button>Back to Dashboard</Button>
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<Protected><Dashboard /></Protected>} />
        <Route path="/pos" element={<Protected compact><POS /></Protected>} />
        <Route path="/invoices" element={<Protected><Invoices /></Protected>} />
        <Route path="/items" element={<Protected><Items /></Protected>} />
        <Route path="/inventory" element={<Protected><Inventory /></Protected>} />
        <Route path="/barcodes" element={<Protected><BarcodeManagement /></Protected>} />
        <Route path="/metal-rates" element={<Protected><MetalRates /></Protected>} />
        <Route path="/customers" element={<Protected><Customers /></Protected>} />
        <Route path="/suppliers" element={<Protected><Suppliers /></Protected>} />
        <Route path="/purchases" element={<Protected><Purchases /></Protected>} />
        <Route path="/old-gold-exchange" element={<Protected><OldGoldExchange /></Protected>} />
        <Route path="/manufacturing" element={<Protected><Manufacturing /></Protected>} />
        <Route path="/returns" element={<Protected><Returns /></Protected>} />
        <Route path="/repairs" element={<Protected><Repairs /></Protected>} />
        <Route path="/cash-session" element={<Protected><CashSession /></Protected>} />
        <Route path="/stock-verification" element={<Protected><StockVerification /></Protected>} />
        <Route path="/reports" element={<Protected><Reports /></Protected>} />
        <Route path="/settings" element={<Protected><Settings /></Protected>} />
        <Route path="/users" element={<Protected><Users /></Protected>} />
        <Route path="/audit-log" element={<Protected><AuditLog /></Protected>} />
        <Route path="*" element={<Protected><NotFound /></Protected>} />
      </Routes>
    </ErrorBoundary>
  );
}
