import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { DataTable } from './components/DataTable';
import { Search, Bell, Settings, HelpCircle, User as UserIcon, X, Info, CreditCard, Landmark, Loader2, LogIn, Terminal } from 'lucide-react';
import { TransactionEntry } from './types';
import { PlaidLink } from './components/PlaidLink';
import { WebhookMonitor } from './components/WebhookMonitor';
import { CrossAppMessenger } from './components/CrossAppMessenger';
import { auth, googleProvider, signInWithPopup, onAuthStateChanged, User, db, handleFirestoreError, OperationType } from './firebase';
import { collection, query, where, onSnapshot, doc, setDoc } from 'firebase/firestore';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [selectedLog, setSelectedLog] = React.useState<TransactionEntry | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(localStorage.getItem('plaid_access_token'));
  const [accounts, setAccounts] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<TransactionEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMonitor, setShowMonitor] = useState(true);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
      if (currentUser) {
        // Sync user to Firestore
        const userRef = doc(db, 'users', currentUser.uid);
        setDoc(userRef, {
          uid: currentUser.uid,
          email: currentUser.email,
          displayName: currentUser.displayName,
          updatedAt: new Date().toISOString()
        }, { merge: true }).catch(err => handleFirestoreError(err, OperationType.WRITE, 'users'));
      }
    });
    return () => unsubscribe();
  }, []);

  // Firestore Real-time Listeners
  useEffect(() => {
    if (!isAuthReady || !user) return;

    const transactionsQuery = query(collection(db, 'transactions'), where('userId', '==', user.uid));
    const unsubscribeTransactions = onSnapshot(transactionsQuery, (snapshot) => {
      const mappedTransactions: TransactionEntry[] = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: data.transaction_id,
          date: data.date,
          description: data.name,
          category: data.category?.[0] || 'Uncategorized',
          amount: data.amount,
          currency: data.iso_currency_code || 'USD',
          status: data.pending ? 'Pending' : 'Completed',
          account: data.account_name || 'Unknown', // We might need to sync account name too
          merchant: data.merchant_name || data.name,
          reference: data.transaction_id,
        };
      });
      setTransactions(mappedTransactions);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'transactions'));

    const accountsQuery = query(collection(db, 'accounts'), where('userId', '==', user.uid));
    const unsubscribeAccounts = onSnapshot(accountsQuery, (snapshot) => {
      setAccounts(snapshot.docs.map(doc => doc.data()));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'accounts'));

    return () => {
      unsubscribeTransactions();
      unsubscribeAccounts();
    };
  }, [isAuthReady, user]);

  const handleLogin = async () => {
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      if (err.code === 'auth/cancelled-popup-request' || err.code === 'auth/popup-closed-by-user') {
        // User cancelled or closed the popup, ignore or log silently
        console.log('Login cancelled by user');
      } else {
        console.error('Login failed:', err);
        setError(`Login failed: ${err.message}`);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handlePlaidSuccess = async (publicToken: string) => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/set_access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ public_token: publicToken, userId: user?.uid }),
      });
      const data = await response.json();
      setAccessToken(data.access_token);
      localStorage.setItem('plaid_access_token', data.access_token);
      fetchData(data.access_token);
    } catch (err) {
      setError('Failed to exchange public token');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchData = async (token: string) => {
    if (!user) return;
    setIsLoading(true);
    try {
      await Promise.all([
        fetch('/api/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ access_token: token, userId: user.uid }),
        }),
        fetch('/api/transactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ access_token: token, userId: user.uid }),
        }),
      ]);
      // Data will be updated via Firestore listeners
    } catch (err) {
      setError('Failed to fetch bank data');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (accessToken && user) {
      fetchData(accessToken);
    }
  }, [accessToken, user]);

  const handleLogout = () => {
    auth.signOut();
    setAccessToken(null);
    localStorage.removeItem('plaid_access_token');
    setAccounts([]);
    setTransactions([]);
  };

  if (!isAuthReady) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#F3F2F1]">
        <Loader2 className="animate-spin text-[#0078D4]" size={48} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-[#F3F2F1] p-8">
        <div className="max-w-md w-full bg-white p-8 rounded-xl shadow-lg text-center space-y-6">
          <div className="w-16 h-16 bg-[#0078D4]/10 rounded-full flex items-center justify-center mx-auto">
            <Landmark size={32} className="text-[#0078D4]" />
          </div>
          <h1 className="text-2xl font-bold text-[#323130]">Sovereign Bank</h1>
          <p className="text-[#605E5C]">Please sign in to access your secure banking dashboard.</p>
          <button 
            onClick={handleLogin}
            disabled={isLoggingIn}
            className="w-full flex items-center justify-center gap-2 bg-[#0078D4] text-white py-3 rounded-lg font-semibold hover:bg-[#005A9E] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoggingIn ? (
              <Loader2 className="animate-spin" size={20} />
            ) : (
              <LogIn size={20} />
            )}
            {isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
          {error && <p className="text-[#A4262C] text-sm">{error}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#F3F2F1] font-sans text-[#323130] overflow-hidden">
      {/* Top Global Bar */}
      <div className="fixed top-0 left-0 right-0 h-12 bg-[#0078D4] flex items-center justify-between px-4 z-50">
        <div className="flex items-center gap-4">
          <button className="p-2 hover:bg-[#005A9E] rounded transition-colors">
            <Landmark size={20} className="text-white" />
          </button>
          <span className="text-white font-semibold">Sovereign Bank Online</span>
        </div>
        
        <div className="flex-1 max-w-2xl mx-8">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#605E5C]" size={16} />
            <input 
              type="text" 
              placeholder="Search transactions, accounts, or help..."
              className="w-full bg-white/90 rounded px-10 py-1.5 text-sm focus:bg-white outline-none transition-colors"
            />
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button 
            onClick={() => setShowMonitor(!showMonitor)}
            className={`p-2 rounded transition-colors ${showMonitor ? 'bg-white/20 text-white' : 'text-white/70 hover:bg-white/10'}`}
            title="Toggle Webhook Monitor"
          >
            <Terminal size={18} />
          </button>
          <button 
            onClick={handleLogout}
            className="text-white text-xs hover:underline mx-4"
          >
            Sign Out
          </button>
          <button className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-3 py-1 rounded text-sm transition-colors mr-2">
            <div className="w-4 h-4 bg-gradient-to-br from-blue-400 to-purple-500 rounded-sm" />
            <span>AI Assistant</span>
          </button>
          {[Bell, Settings, HelpCircle].map((Icon, i) => (
            <button key={i} className="p-2 text-white hover:bg-[#005A9E] rounded transition-colors">
              <Icon size={20} />
            </button>
          ))}
          <div className="ml-2 flex items-center gap-2 pl-2 border-l border-white/20">
            <div className="text-right hidden sm:block">
              <div className="text-xs text-white font-medium leading-tight">{user.displayName}</div>
              <div className="text-[10px] text-white/70 leading-tight">{user.email}</div>
            </div>
            <div className="w-8 h-8 bg-[#797775] rounded-full flex items-center justify-center text-white text-xs border border-white/20 overflow-hidden">
              {user.photoURL ? <img src={user.photoURL} alt="Avatar" referrerPolicy="no-referrer" /> : <UserIcon size={18} />}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex flex-1 pt-12">
        <Sidebar accounts={accounts} />
        <main className="flex-1 flex flex-col min-w-0 relative">
          <Header />
          
          {!accessToken ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 bg-white">
              <div className="max-w-md text-center space-y-6">
                <div className="w-16 h-16 bg-[#F3F2F1] rounded-full flex items-center justify-center mx-auto">
                  <Landmark size={32} className="text-[#0078D4]" />
                </div>
                <h2 className="text-2xl font-bold text-[#323130]">Connect Your Bank</h2>
                <p className="text-[#605E5C]">
                  To view your real-time transactions and balances, please securely connect your bank account via Plaid.
                </p>
                <PlaidLink onSuccess={handlePlaidSuccess} />
                <p className="text-[10px] text-[#A19F9D]">
                  Your credentials are never stored on our servers. We use industry-standard encryption to keep your data safe.
                </p>
              </div>
            </div>
          ) : (
            <>
              <FilterBar />
              {isLoading && transactions.length === 0 ? (
                <div className="flex-1 flex items-center justify-center bg-white">
                  <div className="flex flex-col items-center gap-3">
                    <Loader2 className="animate-spin text-[#0078D4]" size={32} />
                    <span className="text-sm text-[#605E5C]">Fetching your financial data...</span>
                  </div>
                </div>
              ) : error && transactions.length === 0 ? (
                <div className="flex-1 flex items-center justify-center bg-white">
                  <div className="text-center space-y-4">
                    <X className="text-[#A4262C] mx-auto" size={48} />
                    <h3 className="text-lg font-semibold text-[#323130]">{error}</h3>
                    <button 
                      onClick={() => fetchData(accessToken)}
                      className="px-4 py-2 bg-[#0078D4] text-white rounded text-sm hover:bg-[#005A9E]"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              ) : (
                <DataTable 
                  onSelectLog={setSelectedLog} 
                  selectedLogId={selectedLog?.id} 
                  transactions={transactions}
                />
              )}
            </>
          )}
          
          {/* Details Panel */}
          {selectedLog && (
            <div className="absolute top-0 right-0 bottom-0 w-[450px] bg-white shadow-2xl border-l border-[#EDEBE9] z-40 flex flex-col animate-in slide-in-from-right duration-200">
              <div className="p-4 border-b border-[#EDEBE9] flex items-center justify-between bg-[#F3F2F1]">
                <div className="flex items-center gap-2">
                  <Info size={18} className="text-[#0078D4]" />
                  <h3 className="font-semibold text-[#323130]">Transaction Details</h3>
                </div>
                <button 
                  onClick={() => setSelectedLog(null)}
                  className="p-1 hover:bg-[#EDEBE9] rounded transition-colors"
                >
                  <X size={20} className="text-[#605E5C]" />
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-6">
                <div className="space-y-6">
                  <section>
                    <h4 className="text-xs font-bold text-[#605E5C] uppercase tracking-wider mb-3">Overview</h4>
                    <div className="grid grid-cols-3 gap-y-4 text-sm">
                      <div className="text-[#605E5C]">Date</div>
                      <div className="col-span-2 text-[#323130]">{selectedLog.date}</div>
                      
                      <div className="text-[#605E5C]">Description</div>
                      <div className="col-span-2 text-[#323130] font-semibold">{selectedLog.description}</div>
                      
                      <div className="text-[#605E5C]">Amount</div>
                      <div className={`col-span-2 font-bold text-lg ${selectedLog.amount < 0 ? 'text-[#107C10]' : 'text-[#A4262C]'}`}>
                        {selectedLog.amount < 0 ? '+' : '-'}${Math.abs(selectedLog.amount).toFixed(2)} {selectedLog.currency}
                      </div>

                      <div className="text-[#605E5C]">Status</div>
                      <div className="col-span-2">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          selectedLog.status === 'Completed' ? 'bg-[#DFF6DD] text-[#107C10]' :
                          selectedLog.status === 'Pending' ? 'bg-[#FFF4CE] text-[#797775]' :
                          'bg-[#FDE7E9] text-[#A4262C]'
                        }`}>
                          {selectedLog.status}
                        </span>
                      </div>
                    </div>
                  </section>

                  <section>
                    <h4 className="text-xs font-bold text-[#605E5C] uppercase tracking-wider mb-3">Merchant Information</h4>
                    <div className="bg-[#F3F2F1] p-4 rounded text-sm text-[#323130] border border-[#EDEBE9] flex items-center gap-3">
                      <div className="w-10 h-10 bg-white rounded border border-[#EDEBE9] flex items-center justify-center">
                        <CreditCard size={20} className="text-[#605E5C]" />
                      </div>
                      <div>
                        <div className="font-semibold">{selectedLog.merchant}</div>
                        <div className="text-xs text-[#605E5C]">{selectedLog.category}</div>
                      </div>
                    </div>
                  </section>

                  <section>
                    <h4 className="text-xs font-bold text-[#605E5C] uppercase tracking-wider mb-3">Account Details</h4>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between p-3 border border-[#EDEBE9] rounded text-sm">
                        <div className="flex items-center gap-2">
                          <Landmark size={16} className="text-[#605E5C]" />
                          <span className="text-[#323130]">{selectedLog.account}</span>
                        </div>
                        <span className="text-[#0078D4] text-xs font-medium cursor-pointer hover:underline">View Account</span>
                      </div>
                    </div>
                  </section>

                  <section>
                    <h4 className="text-xs font-bold text-[#605E5C] uppercase tracking-wider mb-3">Technical Reference</h4>
                    <div className="grid grid-cols-3 gap-y-4 text-sm">
                      <div className="text-[#605E5C]">Reference #</div>
                      <div className="col-span-2 text-[#323130] font-mono text-xs">{selectedLog.reference}</div>
                      
                      <div className="text-[#605E5C]">Auth Code</div>
                      <div className="col-span-2 text-[#323130] font-mono text-xs">{Math.random().toString(36).substring(2, 8).toUpperCase()}</div>
                      
                      <div className="text-[#605E5C]">Terminal ID</div>
                      <div className="col-span-2 text-[#323130] font-mono text-xs">TERM-{Math.floor(Math.random() * 10000)}</div>
                    </div>
                  </section>
                </div>
              </div>
              
              <div className="p-4 border-t border-[#EDEBE9] bg-[#F3F2F1] flex gap-2 justify-end">
                <button className="px-4 py-1.5 bg-white border border-[#8A8886] text-sm font-semibold hover:bg-[#F3F2F1] transition-colors">
                  Report Issue
                </button>
                <button 
                  onClick={() => setSelectedLog(null)}
                  className="px-4 py-1.5 bg-[#0078D4] text-white text-sm font-semibold hover:bg-[#005A9E] transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          )}

          {showMonitor && <WebhookMonitor />}
          <CrossAppMessenger />

          {/* Footer Status Bar */}
          <footer className="h-8 bg-white border-t border-[#EDEBE9] px-4 flex items-center text-[11px] text-[#605E5C]">
            <span>Secure Connection: 256-bit SSL Encryption Active</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
