import React, { useState, useMemo } from 'react';
import { useAuction } from '../context/AuctionContext.tsx';
import { FCCard } from './FCCard.tsx';
import { TeamLogo } from './TeamLogo.tsx';
import type { Player, TransactionRecord } from '../types/auction.ts';
import {
  ArrowRightLeft,
  ArrowRight,
  Lock,
  Unlock,
  Search,
  CheckCircle,
  AlertCircle,
  History,
  Gavel,
} from 'lucide-react';

export const TransferMarketView: React.FC = () => {
  const {
    state,
    currentUser,
    executeTransfer,
    setGlobalState,
  } = useAuction();

  const isAdmin = currentUser?.role === 'admin';
  const isMarketLive = state?.globalState === 'TRANSFER_MARKET_LIVE';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPosition, setSelectedPosition] = useState('all');
  const [selectedTeamFilter, setSelectedTeamFilter] = useState('all');
  const [logFilter, setLogFilter] = useState<'all' | 'TRANSFER' | 'AUCTION'>('all');

  // Direct Transfer Modal State
  const [transferPlayer, setTransferPlayer] = useState<Player | null>(null);
  const [destinationTeamId, setDestinationTeamId] = useState<string>('');
  const [transferAmount, setTransferAmount] = useState<number>(50);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferSuccess, setTransferSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const players = state?.players || [];
  const teams = state?.teams || [];
  const transactions = state?.transactions || [];

  // All players currently owned by a team (sold or already transferred)
  const ownedPlayers = useMemo(() => {
    return players.filter(
      (p) =>
        (p.status === 'sold' || p.status === 'transferred' || p.status === 'transfer_available') &&
        Boolean(p.soldToTeamId)
    );
  }, [players]);

  const filteredPlayers = useMemo(() => {
    return ownedPlayers.filter((p) => {
      if (selectedPosition !== 'all' && p.positionCategory !== selectedPosition) return false;
      if (selectedTeamFilter !== 'all' && p.soldToTeamId !== selectedTeamFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.currentClub.toLowerCase().includes(q) ||
          (p.soldToTeamName || '').toLowerCase().includes(q) ||
          (p.originalSoldToTeamName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [ownedPlayers, selectedPosition, selectedTeamFilter, searchQuery]);

  // Auction & Transfer activity logs
  const relevantLogs = useMemo(() => {
    return transactions.filter((tx) => {
      if (logFilter === 'all') {
        return tx.transactionType === 'TRANSFER' || tx.transactionType === 'AUCTION';
      }
      return tx.transactionType === logFilter;
    });
  }, [transactions, logFilter]);

  const transferCount = useMemo(
    () => transactions.filter((tx) => tx.transactionType === 'TRANSFER').length,
    [transactions]
  );

  const resolveOriginalSale = (player: Player) => {
    if (player.originalSoldToTeamName && player.originalSoldPrice !== undefined) {
      return {
        teamName: player.originalSoldToTeamName,
        price: player.originalSoldPrice,
      };
    }
    const auctionTx = transactions.find(
      (tx) => tx.playerId === player.id && tx.transactionType === 'AUCTION'
    );
    if (auctionTx) {
      return {
        teamName: auctionTx.buyerTeamName,
        price: auctionTx.amount,
      };
    }
    return {
      teamName: player.soldToTeamName || 'Unknown Team',
      price: player.soldPrice || player.basePrice,
    };
  };

  const formatLogSentence = (tx: TransactionRecord) => {
    if (tx.transactionType === 'TRANSFER') {
      const origTeam = tx.originalTeamName || tx.sellerTeamName || 'Previous Team';
      const origPrice = tx.originalPrice ?? tx.amount;
      const timeStr = new Date(tx.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      if (tx.sellerTeamName && tx.sellerTeamName !== origTeam) {
        return `${tx.playerName} was sold to ${origTeam} at £${origPrice}M (previously ${tx.sellerTeamName}) and now transferred to ${tx.buyerTeamName} at £${tx.amount}M (${timeStr})`;
      }
      return `${tx.playerName} was sold to ${origTeam} at £${origPrice}M and now transferred to ${tx.buyerTeamName} at £${tx.amount}M (${timeStr})`;
    }

    if (tx.transactionType === 'AUCTION') {
      const timeStr = new Date(tx.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      return `${tx.playerName} was sold to ${tx.buyerTeamName} at £${tx.amount}M (${timeStr})`;
    }

    return tx.notes || '—';
  };

  const handleOpenTransferModal = (player: Player) => {
    const firstEligibleDestination = teams.find((t) => t.id !== player.soldToTeamId);
    setTransferPlayer(player);
    setDestinationTeamId(firstEligibleDestination?.id || '');
    setTransferAmount(player.soldPrice || player.basePrice);
    setTransferError(null);
  };

  const handleConfirmTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferPlayer || !destinationTeamId) return;

    setIsSubmitting(true);
    setTransferError(null);

    const res = await executeTransfer(transferPlayer.id, destinationTeamId, transferAmount);
    setIsSubmitting(false);

    if (res.success) {
      const destTeam = teams.find((t) => t.id === destinationTeamId);
      const orig = resolveOriginalSale(transferPlayer);
      setTransferSuccess(
        `${transferPlayer.name} (sold to ${orig.teamName} at £${orig.price}M) transferred to ${destTeam?.teamName || 'new team'} at £${transferAmount}M.`
      );
      setTransferPlayer(null);
      setTimeout(() => setTransferSuccess(null), 6000);
    } else {
      setTransferError(res.error || 'Transfer failed');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 font-mono">
      {/* Top Banner with Open / Close Transfer Market Window */}
      <div className="bg-white border-4 border-black brutal-shadow-lg p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span
              className={`px-2.5 py-0.5 border-2 border-black font-black text-xs uppercase flex items-center gap-1.5 ${
                isMarketLive ? 'bg-[#00E5FF] text-black animate-pulse' : 'bg-[#FF5CA8] text-black'
              }`}
            >
              {isMarketLive ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{isMarketLive ? 'TRANSFER MARKET OPEN' : 'TRANSFER MARKET CLOSED'}</span>
            </span>
            <span className="bg-[#FFF8E7] px-2 py-0.5 border border-black text-[10px] font-black uppercase">
              {ownedPlayers.length} OWNED PLAYERS · {transferCount} TRANSFERS LOGGED
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-heading font-black text-black uppercase tracking-tight">
            ADMIN TRANSFER MARKET WINDOW
          </h1>
          <p className="text-xs sm:text-sm text-black/80 font-bold mt-1">
            Open the transfer market window to move auctioned players between franchises and track the complete transfer log.
          </p>
        </div>

        {/* Admin Open / Close Transfer Market Controls */}
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            {isMarketLive ? (
              <button
                onClick={() => setGlobalState('TRANSFER_MARKET_CLOSED')}
                className="px-4 py-2.5 bg-[#FF1744] hover:bg-black text-white font-mono text-xs font-black uppercase border-3 border-black brutal-shadow-sm cursor-pointer transition-colors flex items-center gap-2"
              >
                <Lock className="w-4 h-4" />
                <span>CLOSE TRANSFER MARKET WINDOW</span>
              </button>
            ) : (
              <button
                onClick={() => setGlobalState('TRANSFER_MARKET_LIVE')}
                className="px-4 py-2.5 bg-[#00E5FF] hover:bg-black hover:text-white text-black font-mono text-xs font-black uppercase border-3 border-black brutal-shadow-sm cursor-pointer transition-colors flex items-center gap-2"
              >
                <Unlock className="w-4 h-4" />
                <span>OPEN TRANSFER MARKET WINDOW</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Feedback Banners */}
      {!isMarketLive && (
        <div className="bg-[#FFD600] border-4 border-black brutal-shadow p-4 flex items-center justify-between gap-3 text-xs font-black uppercase">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>
              TRANSFER MARKET WINDOW IS CURRENTLY CLOSED. OPEN THE WINDOW ABOVE TO EXECUTE TRANSFERS.
            </span>
          </div>
        </div>
      )}

      {transferSuccess && (
        <div className="bg-[#B6FF3B] border-4 border-black brutal-shadow p-4 flex items-center gap-2 text-xs font-black text-black">
          <CheckCircle className="w-4 h-4 flex-shrink-0" />
          <span>{transferSuccess}</span>
        </div>
      )}

      {/* FRANCHISE PURSES & SQUADS LIVE SNAPSHOT */}
      <div className="bg-white border-4 border-black brutal-shadow p-4 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b-2 border-black">
          <span className="font-heading font-black text-sm uppercase text-black">
            LIVE FRANCHISE PURSES &amp; SQUAD COUNTS
          </span>
          <span className="text-[10px] font-black uppercase text-black/70">
            UPDATES AUTOMATICALLY AFTER EVERY TRANSFER
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {teams.map((t) => (
            <div key={t.id} className="bg-[#FFF8E7] border-2 border-black p-2.5 space-y-1">
              <div className="flex items-center gap-1.5">
                <TeamLogo logo={t.logo} name={t.teamName} size="xs" className="w-4 h-4 flex-shrink-0" />
                <span className="font-heading font-black text-[11px] uppercase truncate">{t.teamName}</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="bg-[#B6FF3B] px-1.5 py-0.2 border border-black font-black">
                  £{t.remainingBalance}M
                </span>
                <span className="font-bold text-black/80">
                  {t.boughtPlayers.length}/{t.maxSquadSize}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* AUCTION & TRANSFER LOG SECTION */}
      <div className="bg-white border-4 border-black brutal-shadow-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b-2 border-black">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-black" />
            <div>
              <h2 className="text-lg font-heading font-black uppercase text-black">
                AUCTION SALE &amp; TRANSFER LOG
              </h2>
              <p className="text-[11px] text-black/70 font-bold">
                Full record of which team each player was sold to and where they were transferred.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-black">
            <button
              onClick={() => setLogFilter('all')}
              className={`px-3 py-1.5 border-2 border-black uppercase cursor-pointer ${
                logFilter === 'all' ? 'bg-black text-white' : 'bg-[#FFF8E7] text-black hover:bg-black/10'
              }`}
            >
              ALL LOGS
            </button>
            <button
              onClick={() => setLogFilter('TRANSFER')}
              className={`px-3 py-1.5 border-2 border-black uppercase cursor-pointer ${
                logFilter === 'TRANSFER'
                  ? 'bg-[#00E5FF] text-black'
                  : 'bg-[#FFF8E7] text-black hover:bg-black/10'
              }`}
            >
              TRANSFERS ({transferCount})
            </button>
            <button
              onClick={() => setLogFilter('AUCTION')}
              className={`px-3 py-1.5 border-2 border-black uppercase cursor-pointer ${
                logFilter === 'AUCTION'
                  ? 'bg-[#B6FF3B] text-black'
                  : 'bg-[#FFF8E7] text-black hover:bg-black/10'
              }`}
            >
              AUCTION SOLD
            </button>
          </div>
        </div>

        {relevantLogs.length === 0 ? (
          <div className="p-8 bg-[#FFF8E7] border-2 border-black text-center text-xs font-bold text-black/60">
            No auction sales or transfers logged yet.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {relevantLogs.map((tx) => {
              const isTransfer = tx.transactionType === 'TRANSFER';
              return (
                <div
                  key={tx.id}
                  className={`p-3.5 border-2 border-black flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                    isTransfer ? 'bg-[#E6FCFF]' : 'bg-[#FFFDF0]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 border border-black text-[10px] font-black uppercase flex items-center gap-1 ${
                          isTransfer ? 'bg-[#00E5FF] text-black' : 'bg-[#B6FF3B] text-black'
                        }`}
                      >
                        {isTransfer ? (
                          <>
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>TRANSFERRED</span>
                          </>
                        ) : (
                          <>
                            <Gavel className="w-3 h-3" />
                            <span>SOLD IN AUCTION</span>
                          </>
                        )}
                      </span>
                      <span className="font-heading font-black text-sm uppercase text-black">
                        {tx.playerName}
                      </span>
                      <span className="text-[10px] text-black/60 font-bold">
                        {new Date(tx.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>

                    <p className="text-xs font-bold text-black">{formatLogSentence(tx)}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-black uppercase flex-shrink-0">
                    {isTransfer ? (
                      <>
                        <span className="bg-[#FFD600] text-black px-2 py-1 border border-black">
                          SOLD: {tx.originalTeamName || tx.sellerTeamName} (£
                          {tx.originalPrice ?? tx.amount}M)
                        </span>
                        <ArrowRight className="w-4 h-4 text-black" />
                        <span className="bg-black text-white px-2 py-1 border border-black">
                          TRANSFERRED: {tx.buyerTeamName} (£{tx.amount}M)
                        </span>
                      </>
                    ) : (
                      <span className="bg-[#FFD600] text-black px-2.5 py-1 border border-black">
                        SOLD TO {tx.buyerTeamName} · £{tx.amount}M
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* OWNED PLAYERS DIRECTORY FOR DIRECT TRANSFER */}
      <div className="space-y-4">
        <div className="bg-white border-4 border-black brutal-shadow p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-black/50" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sold player or owning team..."
              className="w-full pl-9 pr-3 py-2 bg-[#FFF8E7] border-2 border-black font-bold focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="font-black uppercase text-black/70">POSITION:</span>
            <select
              value={selectedPosition}
              onChange={(e) => setSelectedPosition(e.target.value)}
              className="flex-1 py-2 px-2 bg-[#FFF8E7] border-2 border-black font-bold focus:outline-none"
            >
              <option value="all">ALL POSITIONS</option>
              <option value="FORWARD">FORWARDS</option>
              <option value="MIDFIELDER">MIDFIELDERS</option>
              <option value="DEFENDER">DEFENDERS</option>
              <option value="GOALKEEPER">GOALKEEPERS</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-black uppercase text-black/70">CURRENT TEAM:</span>
            <select
              value={selectedTeamFilter}
              onChange={(e) => setSelectedTeamFilter(e.target.value)}
              className="flex-1 py-2 px-2 bg-[#FFF8E7] border-2 border-black font-bold focus:outline-none"
            >
              <option value="all">ALL TEAMS ({ownedPlayers.length})</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.teamName} ({t.boughtPlayers.length}/{t.maxSquadSize})
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredPlayers.length === 0 ? (
          <div className="bg-white border-4 border-black brutal-shadow p-12 text-center">
            <p className="text-sm font-bold text-black/70">
              No sold players available for transfer matching the selected filters.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {filteredPlayers.map((player) => {
              const origSale = resolveOriginalSale(player);
              const isAlreadyTransferred = player.status === 'transferred';

              return (
                <div
                  key={player.id}
                  className="bg-white border-4 border-black brutal-shadow p-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-[10px] pb-2 border-b-2 border-black mb-2">
                      <span className="font-black uppercase text-black/70">CURRENT TEAM:</span>
                      <span
                        className={`px-2 py-0.5 border border-black font-black uppercase truncate max-w-[130px] ${
                          isAlreadyTransferred
                            ? 'bg-[#00E5FF] text-black'
                            : 'bg-[#FFD600] text-black'
                        }`}
                      >
                        {player.soldToTeamName}
                      </span>
                    </div>

                    <div className="w-full flex items-center justify-center py-2">
                      <FCCard player={player} size="sm" showHover={false} />
                    </div>

                    <div className="text-center mt-2">
                      <h3 className="font-heading font-black text-sm uppercase text-black truncate">
                        {player.name}
                      </h3>
                      <div className="text-[10px] text-black/70 font-bold">
                        {player.position} · OVR {player.stats?.overall}
                      </div>
                      {isAlreadyTransferred && (
                        <div className="mt-1 text-[9px] bg-[#E6FCFF] border border-black px-1.5 py-0.5 font-black uppercase">
                          Sold to {origSale.teamName} (£{origSale.price}M)
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t-2 border-black">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="text-[10px] font-black text-black/70">
                        {isAlreadyTransferred ? 'TRANSFER FEE' : 'AUCTION SOLD PRICE'}
                      </span>
                      <span className="font-black text-black">£{player.soldPrice}M</span>
                    </div>

                    {isAdmin && (
                      <button
                        onClick={() => handleOpenTransferModal(player)}
                        disabled={!isMarketLive}
                        className={`w-full py-2 text-xs font-black uppercase border-2 border-black brutal-shadow-sm flex items-center justify-center gap-1.5 transition-all ${
                          isMarketLive
                            ? 'bg-[#00E5FF] hover:bg-black hover:text-white text-black cursor-pointer'
                            : 'bg-black/10 text-black/40 cursor-not-allowed'
                        }`}
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>TRANSFER PLAYER</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ADMIN DIRECT TRANSFER MODAL */}
      {transferPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 animate-fadeIn">
          <form
            onSubmit={handleConfirmTransfer}
            className="relative w-full max-w-md bg-white border-4 border-black p-6 sm:p-7 brutal-shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between pb-3 border-b-2 border-black">
              <div>
                <span className="bg-[#00E5FF] text-black font-black text-[10px] px-2 py-0.5 border border-black uppercase">
                  EXECUTE PLAYER TRANSFER
                </span>
                <h3 className="text-2xl font-heading font-black text-black uppercase mt-1">
                  {transferPlayer.name}
                </h3>
                <div className="text-xs text-black/70 font-bold mt-0.5">
                  CURRENTLY OWNED BY: <strong className="text-black">{transferPlayer.soldToTeamName}</strong> (£
                  {transferPlayer.soldPrice}M)
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTransferPlayer(null)}
                className="p-1.5 bg-[#FF5CA8] hover:bg-black hover:text-white border-2 border-black font-bold cursor-pointer text-xs"
              >
                ✕
              </button>
            </div>

            {(() => {
              const origSale = resolveOriginalSale(transferPlayer);
              return (
                <div className="bg-[#FFF8E7] border-2 border-black p-3 text-xs space-y-1">
                  <div className="font-bold text-black/80">
                    Originally sold to <strong className="text-black">{origSale.teamName}</strong> at{' '}
                    <strong className="text-black">£{origSale.price}M</strong>
                  </div>
                </div>
              );
            })()}

            <div>
              <label className="block text-xs font-black uppercase text-black mb-1.5">
                TRANSFER TO FRANCHISE:
              </label>
              <select
                value={destinationTeamId}
                onChange={(e) => setDestinationTeamId(e.target.value)}
                className="w-full p-2.5 bg-[#FFF8E7] border-2 border-black font-bold text-xs focus:outline-none"
                required
              >
                {teams
                  .filter((t) => t.id !== transferPlayer.soldToTeamId)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.teamName} (Purse: £{t.remainingBalance}M · Squad: {t.boughtPlayers.length}/
                      {t.maxSquadSize})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-black uppercase text-black mb-1.5">
                TRANSFER FEE (£M):
              </label>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-heading font-black">£</span>
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(Number(e.target.value))}
                  className="w-full text-2xl font-heading font-black py-2 px-3 border-3 border-black bg-[#FFF8E7] focus:outline-none focus:bg-white"
                  required
                />
                <span className="text-2xl font-heading font-black">M</span>
              </div>
            </div>

            {destinationTeamId && (() => {
              const dest = teams.find((t) => t.id === destinationTeamId);
              const seller = teams.find((t) => t.id === transferPlayer.soldToTeamId);
              if (!dest) return null;
              const fee = Number(transferAmount) || 0;
              const destAfter = Number((dest.remainingBalance - fee).toFixed(1));
              const sellerAfter = seller ? Number((seller.remainingBalance + fee).toFixed(1)) : null;
              return (
                <div className="bg-[#FFFDF0] border-2 border-black p-2.5 text-[11px] space-y-1.5">
                  {seller && (
                    <div className="flex items-center justify-between">
                      <span className="font-black uppercase">FROM: {seller.teamName}</span>
                      <span className="font-bold">
                        £{seller.remainingBalance}M ➔ <strong>£{sellerAfter}M</strong>
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-black uppercase">
                      <TeamLogo logo={dest.logo} name={dest.teamName} size="xs" className="w-5 h-5" />
                      <span>TO: {dest.teamName}</span>
                    </div>
                    <span className={`font-bold ${destAfter < 0 ? 'text-red-600' : ''}`}>
                      £{dest.remainingBalance}M ➔ <strong>£{destAfter}M</strong>
                    </span>
                  </div>
                </div>
              );
            })()}

            {transferError && (
              <div className="p-2.5 bg-red-100 border-2 border-red-600 text-red-700 font-bold text-xs">
                {transferError}
              </div>
            )}

            <div className="pt-3 border-t-2 border-black flex gap-3">
              <button
                type="button"
                onClick={() => setTransferPlayer(null)}
                className="flex-1 py-2.5 border-2 border-black font-heading font-black text-xs uppercase bg-[#FFF8E7] hover:bg-black/10 cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 py-2.5 bg-[#00C853] hover:bg-black text-white font-heading font-black text-xs uppercase border-2 border-black brutal-shadow-sm cursor-pointer transition-colors"
              >
                {isSubmitting ? 'TRANSFERRING...' : 'CONFIRM TRANSFER'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
