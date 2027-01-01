import { Navigate, Route, Routes } from 'react-router-dom';
import { LoginPage } from '../features/auth/LoginPage';
import { CategoriesPage } from '../features/categories/CategoriesPage';
import { FuelCatatPage } from '../features/fuel/FuelCatatPage';
import { FuelFormPage } from '../features/fuel/FuelFormPage';
import { FuelOcrReviewPage } from '../features/fuel/FuelOcrReviewPage';
import { FuelPage } from '../features/fuel/FuelPage';
import { LandingPage } from '../features/landing/LandingPage';
import { OcrReviewPage } from '../features/receipts/OcrReviewPage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { SchedulePage } from '../features/schedule/SchedulePage';
import { UsersPage } from '../features/users/UsersPage';
import { CatatPage } from '../features/transactions/CatatPage';
import { HistoryPage } from '../features/transactions/HistoryPage';
import { TransactionFormPage } from '../features/transactions/TransactionFormPage';
import { VehiclesPage } from '../features/vehicles/VehiclesPage';
import { Layout, RequireAuth } from './Layout';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route path="servis" element={<HistoryPage />} />
        <Route path="riwayat/:id" element={<HistoryPage />} />
        <Route path="unit" element={<VehiclesPage />} />
        <Route path="catat" element={<CatatPage />} />
        <Route path="catat/manual" element={<TransactionFormPage />} />
        <Route path="catat/manual/:id" element={<TransactionFormPage />} />
        <Route path="periksa/:notaId" element={<OcrReviewPage />} />
        <Route path="laporan" element={<ReportsPage />} />
        <Route path="bbm" element={<FuelPage />} />
        <Route path="bbm/catat" element={<FuelCatatPage />} />
        <Route path="bbm/catat/manual" element={<FuelFormPage />} />
        <Route path="bbm/catat/:id" element={<FuelFormPage />} />
        <Route path="bbm/periksa/:notaId" element={<FuelOcrReviewPage />} />
        <Route path="bbm/:id" element={<FuelPage />} />
        <Route path="jadwal" element={<SchedulePage />} />
        <Route path="kategori" element={<CategoriesPage />} />
        <Route path="pengguna" element={<UsersPage />} />
        <Route path="*" element={<Navigate to="/servis" replace />} />
      </Route>
    </Routes>
  );
}
