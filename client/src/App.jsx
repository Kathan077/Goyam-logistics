import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/auth/LoginPage';
import CompanySelectPage from './pages/auth/CompanySelectPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import InquiriesPage from './pages/inquiries/InquiriesPage';
import PurchasingPage from './pages/purchasing/PurchasingPage';
import BookingListPage from './pages/bookings/BookingListPage';
import BookingCreatePage from './pages/bookings/BookingCreatePage';
import LRListPage from './pages/lrs/LRListPage';
import LRCreatePage from './pages/lrs/LRCreatePage';
import CustomersPage from './pages/masters/CustomersPage';
import ConsignorsPage from './pages/masters/ConsignorsPage';
import DriversPage from './pages/masters/DriversPage';
import VehiclesPage from './pages/masters/VehiclesPage';
import LocationsPage from './pages/masters/LocationsPage';
import FuelPumpsPage from './pages/masters/FuelPumpsPage';
import ExpenseHeadsPage from './pages/masters/ExpenseHeadsPage';
import ReportsOverviewPage from './pages/reports/ReportsOverviewPage';
import SystemSettingsPage from './pages/settings/SystemSettingsPage';
import UsersPage from './pages/users/UsersPage';
import ContainerRegisterPage from './pages/container-register/ContainerRegisterPage';

// Protected Route Guard with optional Company Requirement
const ProtectedRoute = ({ children, requireCompany = true }) => {
  const { isAuthenticated, isLoading, activeCompany } = useAuth();

  if (isLoading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0B192C',
        color: '#F97316'
      }}>
        <div className="spinner" style={{ width: '40px', height: '40px', borderTopColor: '#F97316' }} />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // If page requires active operating company and none is chosen yet, route to selection
  if (requireCompany && !activeCompany) {
    return <Navigate to="/select-company" replace />;
  }

  return children;
};

// Root Redirect based on Auth & Company State
const RootRedirect = () => {
  const { isAuthenticated, isLoading, activeCompany } = useAuth();

  if (isLoading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0B192C',
        color: '#F97316'
      }}>
        <div className="spinner" style={{ width: '40px', height: '40px', borderTopColor: '#F97316' }} />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={activeCompany ? "/dashboard" : "/select-company"} replace />;
};

export const App = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/select-company"
            element={
              <ProtectedRoute requireCompany={false}>
                <CompanySelectPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute requireCompany={true}>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inquiries"
            element={
              <ProtectedRoute requireCompany={true}>
                <InquiriesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/bookings"
            element={
              <ProtectedRoute requireCompany={true}>
                <BookingListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/bookings/create"
            element={
              <ProtectedRoute requireCompany={true}>
                <BookingCreatePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lrs"
            element={
              <ProtectedRoute requireCompany={true}>
                <LRListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lrs/create"
            element={
              <ProtectedRoute requireCompany={true}>
                <LRCreatePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/purchasing"
            element={
              <ProtectedRoute requireCompany={true}>
                <PurchasingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/container-register"
            element={
              <ProtectedRoute requireCompany={true}>
                <ContainerRegisterPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/masters/customers"
            element={
              <ProtectedRoute requireCompany={true}>
                <CustomersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/masters/consignors"
            element={
              <ProtectedRoute requireCompany={true}>
                <ConsignorsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vehicles"
            element={
              <ProtectedRoute requireCompany={true}>
                <VehiclesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/masters/vehicles"
            element={
              <ProtectedRoute requireCompany={true}>
                <VehiclesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/drivers"
            element={
              <ProtectedRoute requireCompany={true}>
                <DriversPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/masters/drivers"
            element={
              <ProtectedRoute requireCompany={true}>
                <DriversPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/users"
            element={
              <ProtectedRoute requireCompany={true}>
                <UsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/masters/locations"
            element={
              <ProtectedRoute requireCompany={true}>
                <LocationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/masters/distances"
            element={
              <ProtectedRoute requireCompany={true}>
                <LocationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/masters/fuel-pumps"
            element={
              <ProtectedRoute requireCompany={true}>
                <FuelPumpsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/masters/charges"
            element={
              <ProtectedRoute requireCompany={true}>
                <ExpenseHeadsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute requireCompany={true}>
                <ReportsOverviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute requireCompany={true}>
                <SystemSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
