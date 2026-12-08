import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Spinner } from 'react-bootstrap';

export default function ProtectedRoute({ children }) {
  const { token, user, loading } = useSelector((s) => s.auth);
  if (!token) return <Navigate to="/login" replace />;
  if (loading || !user) return <div className="text-center py-5"><Spinner /></div>;
  return children;
}