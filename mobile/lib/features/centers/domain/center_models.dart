// Read-only models for 볼링장 대회 (상주리그 / 챔프전 / 이벤트전).
// Parsing is lenient: a missing field falls back to an empty value so a
// partially filled tournament on the website never breaks the app screen.

String _string(Object? value, [String fallback = '']) =>
    value is String ? value : (value == null ? fallback : '$value');

String? _nullableString(Object? value) =>
    value is String && value.trim().isNotEmpty ? value : null;

int _int(Object? value) => value is num ? value.toInt() : 0;

double _double(Object? value) => value is num ? value.toDouble() : 0;

double? _nullableDouble(Object? value) =>
    value is num ? value.toDouble() : null;

bool _bool(Object? value) => value == true;

DateTime? _date(Object? value) =>
    value is String ? DateTime.tryParse(value)?.toLocal() : null;

List<Map<String, dynamic>> _maps(Object? value) => value is List
    ? value
          .whereType<Map>()
          .map((Map item) => Map<String, dynamic>.from(item))
          .toList(growable: false)
    : const <Map<String, dynamic>>[];

Map<String, dynamic> _map(Object? value) =>
    value is Map ? Map<String, dynamic>.from(value) : const <String, dynamic>{};

List<int> _ints(Object? value) =>
    value is List ? value.map(_int).toList(growable: false) : const <int>[];

enum CenterTournamentStatus { upcoming, open, closed, ongoing, finished }

CenterTournamentStatus parseTournamentStatus(Object? value) => switch (value) {
  'OPEN' => CenterTournamentStatus.open,
  'CLOSED' => CenterTournamentStatus.closed,
  'ONGOING' => CenterTournamentStatus.ongoing,
  'FINISHED' => CenterTournamentStatus.finished,
  _ => CenterTournamentStatus.upcoming,
};

class CenterSummary {
  const CenterSummary({
    required this.id,
    required this.name,
    required this.address,
    required this.isMember,
    required this.activeTournamentCount,
  });

  factory CenterSummary.fromJson(Map<String, dynamic> json) => CenterSummary(
    id: _string(json['id']),
    name: _string(json['name']),
    address: _string(json['address']),
    isMember: _bool(json['isMember']),
    activeTournamentCount: _int(json['activeTournamentCount']),
  );

  final String id;
  final String name;
  final String address;
  final bool isMember;
  final int activeTournamentCount;
}

class CenterRoundPreview {
  const CenterRoundPreview({
    required this.id,
    required this.roundNumber,
    required this.date,
    required this.status,
    required this.statusLabel,
    required this.participantCount,
    required this.isRegistered,
  });

  factory CenterRoundPreview.fromJson(Map<String, dynamic> json) =>
      CenterRoundPreview(
        id: _string(json['id']),
        roundNumber: _int(json['roundNumber']),
        date: _date(json['date']),
        status: parseTournamentStatus(json['status']),
        statusLabel: _string(json['statusLabel']),
        participantCount: _int(json['participantCount']),
        isRegistered: _bool(json['isRegistered']),
      );

  final String id;
  final int roundNumber;
  final DateTime? date;
  final CenterTournamentStatus status;
  final String statusLabel;
  final int participantCount;
  final bool isRegistered;
}

class CenterTournamentSummary {
  const CenterTournamentSummary({
    required this.id,
    required this.name,
    required this.type,
    required this.typeLabel,
    required this.status,
    required this.statusLabel,
    required this.startDate,
    required this.endDate,
    required this.roundCount,
    required this.participantCount,
    required this.isRegistered,
    required this.isSpecial,
    required this.nextRound,
  });

  factory CenterTournamentSummary.fromJson(Map<String, dynamic> json) {
    final Object? next = json['nextRound'];
    return CenterTournamentSummary(
      id: _string(json['id']),
      name: _string(json['name']),
      type: _string(json['type']),
      typeLabel: _string(json['typeLabel'], '대회'),
      status: parseTournamentStatus(json['status']),
      statusLabel: _string(json['statusLabel']),
      startDate: _date(json['startDate']),
      endDate: _date(json['endDate']),
      roundCount: _int(json['roundCount']),
      participantCount: _int(json['participantCount']),
      isRegistered: _bool(json['isRegistered']),
      isSpecial: _bool(json['isSpecial']),
      nextRound: next is Map
          ? CenterRoundPreview.fromJson(Map<String, dynamic>.from(next))
          : null,
    );
  }

  final String id;
  final String name;
  final String type;
  final String typeLabel;
  final CenterTournamentStatus status;
  final String statusLabel;
  final DateTime? startDate;
  final DateTime? endDate;
  final int roundCount;
  final int participantCount;
  final bool isRegistered;
  final bool isSpecial;
  final CenterRoundPreview? nextRound;
}

class CenterDetail {
  const CenterDetail({
    required this.id,
    required this.name,
    required this.address,
    required this.phone,
    required this.description,
    required this.isMember,
    required this.memberTeamName,
    required this.webUrl,
    required this.tournaments,
  });

  factory CenterDetail.fromJson(Map<String, dynamic> json) {
    final Object? membership = json['membership'];
    return CenterDetail(
      id: _string(json['id']),
      name: _string(json['name']),
      address: _string(json['address']),
      phone: _nullableString(json['phone']),
      description: _nullableString(json['description']),
      isMember: membership is Map,
      memberTeamName: membership is Map
          ? _nullableString(membership['teamName'])
          : null,
      webUrl: _nullableString(json['webUrl']),
      tournaments: _maps(json['tournaments'])
          .map(CenterTournamentSummary.fromJson)
          .toList(growable: false),
    );
  }

  final String id;
  final String name;
  final String address;
  final String? phone;
  final String? description;
  final bool isMember;
  final String? memberTeamName;
  final String? webUrl;
  final List<CenterTournamentSummary> tournaments;
}

class TournamentInfoItem {
  const TournamentInfoItem({required this.label, required this.value});

  factory TournamentInfoItem.fromJson(Map<String, dynamic> json) =>
      TournamentInfoItem(
        label: _string(json['label']),
        value: _string(json['value']),
      );

  final String label;
  final String value;
}

class TournamentAttachmentLink {
  const TournamentAttachmentLink({required this.name, required this.url});

  factory TournamentAttachmentLink.fromJson(Map<String, dynamic> json) =>
      TournamentAttachmentLink(
        name: _string(json['name'], '첨부파일'),
        url: _string(json['url']),
      );

  final String name;
  final String url;
}

class TournamentRoundItem {
  const TournamentRoundItem({
    required this.id,
    required this.roundNumber,
    required this.label,
    required this.date,
    required this.status,
    required this.statusLabel,
    required this.participantCount,
    required this.hasResults,
    required this.isRegistered,
    required this.myLane,
  });

  factory TournamentRoundItem.fromJson(Map<String, dynamic> json) =>
      TournamentRoundItem(
        id: _string(json['id']),
        roundNumber: _int(json['roundNumber']),
        label: _string(json['label']),
        date: _date(json['date']),
        status: parseTournamentStatus(json['status']),
        statusLabel: _string(json['statusLabel']),
        participantCount: _int(json['participantCount']),
        hasResults: _bool(json['hasResults']),
        isRegistered: _bool(json['isRegistered']),
        myLane: _nullableString(json['myLane']),
      );

  final String id;
  final int roundNumber;
  final String label;
  final DateTime? date;
  final CenterTournamentStatus status;
  final String statusLabel;
  final int participantCount;
  final bool hasResults;
  final bool isRegistered;
  final String? myLane;
}

class CenterTournamentDetail {
  const CenterTournamentDetail({
    required this.id,
    required this.name,
    required this.type,
    required this.typeLabel,
    required this.status,
    required this.statusLabel,
    required this.description,
    required this.startDate,
    required this.endDate,
    required this.participantCount,
    required this.centerName,
    required this.isRegistered,
    required this.isSpecial,
    required this.infoItems,
    required this.attachments,
    required this.hasTeamLeaderboard,
    required this.hasIndividualLeaderboard,
    required this.webUrl,
    required this.rounds,
  });

  factory CenterTournamentDetail.fromJson(Map<String, dynamic> json) =>
      CenterTournamentDetail(
        id: _string(json['id']),
        name: _string(json['name']),
        type: _string(json['type']),
        typeLabel: _string(json['typeLabel'], '대회'),
        status: parseTournamentStatus(json['status']),
        statusLabel: _string(json['statusLabel']),
        description: _nullableString(json['description']),
        startDate: _date(json['startDate']),
        endDate: _date(json['endDate']),
        participantCount: _int(json['participantCount']),
        centerName: _string(_map(json['center'])['name']),
        isRegistered: _bool(json['isRegistered']),
        isSpecial: _bool(json['isSpecial']),
        infoItems: _maps(json['infoItems'])
            .map(TournamentInfoItem.fromJson)
            .toList(growable: false),
        attachments: _maps(json['attachments'])
            .map(TournamentAttachmentLink.fromJson)
            .where((TournamentAttachmentLink item) => item.url.isNotEmpty)
            .toList(growable: false),
        hasTeamLeaderboard: _bool(json['hasTeamLeaderboard']),
        hasIndividualLeaderboard: _bool(json['hasIndividualLeaderboard']),
        webUrl: _nullableString(json['webUrl']),
        rounds: _maps(json['rounds'])
            .map(TournamentRoundItem.fromJson)
            .toList(growable: false),
      );

  final String id;
  final String name;
  final String type;
  final String typeLabel;
  final CenterTournamentStatus status;
  final String statusLabel;
  final String? description;
  final DateTime? startDate;
  final DateTime? endDate;
  final int participantCount;
  final String centerName;
  final bool isRegistered;
  final bool isSpecial;
  final List<TournamentInfoItem> infoItems;
  final List<TournamentAttachmentLink> attachments;
  final bool hasTeamLeaderboard;
  final bool hasIndividualLeaderboard;
  final String? webUrl;
  final List<TournamentRoundItem> rounds;

  bool get isLeague => type == 'LEAGUE';
}

class LeagueTeamStanding {
  const LeagueTeamStanding({
    required this.rank,
    required this.name,
    required this.wins,
    required this.draws,
    required this.losses,
    required this.points,
    required this.totalPinfall,
    required this.average,
    required this.highSeries,
    required this.highGame,
    required this.isMine,
  });

  factory LeagueTeamStanding.fromJson(Map<String, dynamic> json) =>
      LeagueTeamStanding(
        rank: _int(json['rank']),
        name: _string(json['name']),
        wins: _int(json['wins']),
        draws: _int(json['draws']),
        losses: _int(json['losses']),
        points: _double(json['points']),
        totalPinfall: _int(json['totalPinfall']),
        average: _double(json['average']),
        highSeries: _int(json['highSeries']),
        highGame: _int(json['highGame']),
        isMine: _bool(json['isMine']),
      );

  final int rank;
  final String name;
  final int wins;
  final int draws;
  final int losses;
  final double points;
  final int totalPinfall;
  final double average;
  final int highSeries;
  final int highGame;
  final bool isMine;
}

class LeagueAwardRow {
  const LeagueAwardRow({
    required this.rank,
    required this.name,
    required this.teamName,
    required this.value,
  });

  factory LeagueAwardRow.fromJson(Map<String, dynamic> json) => LeagueAwardRow(
    rank: _int(json['rank']),
    name: _string(json['name']),
    teamName: _nullableString(json['teamName']),
    value: _double(json['value']),
  );

  final int rank;
  final String name;
  final String? teamName;
  final double value;
}

class LeagueAwardGroup {
  const LeagueAwardGroup({
    required this.average,
    required this.highSeries,
    required this.highGame,
  });

  factory LeagueAwardGroup.fromJson(Map<String, dynamic> json) {
    List<LeagueAwardRow> rows(String key) =>
        _maps(json[key]).map(LeagueAwardRow.fromJson).toList(growable: false);
    return LeagueAwardGroup(
      average: rows('average'),
      highSeries: rows('highSeries'),
      highGame: rows('highGame'),
    );
  }

  final List<LeagueAwardRow> average;
  final List<LeagueAwardRow> highSeries;
  final List<LeagueAwardRow> highGame;

  bool get isEmpty => average.isEmpty && highSeries.isEmpty && highGame.isEmpty;
}

class LeagueTeamLeaderboard {
  const LeagueTeamLeaderboard({
    required this.tournamentName,
    required this.currentRound,
    required this.reportNotice,
    required this.standings,
    required this.teamAwards,
    required this.individualAwards,
    required this.webUrl,
  });

  factory LeagueTeamLeaderboard.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic> awards = _map(json['awards']);
    return LeagueTeamLeaderboard(
      tournamentName: _string(_map(json['tournament'])['name']),
      currentRound: _int(json['currentRound']),
      reportNotice: _nullableString(json['reportNotice']),
      standings: _maps(json['standings'])
          .map(LeagueTeamStanding.fromJson)
          .toList(growable: false),
      teamAwards: LeagueAwardGroup.fromJson(_map(awards['team'])),
      individualAwards: LeagueAwardGroup.fromJson(_map(awards['individual'])),
      webUrl: _nullableString(json['webUrl']),
    );
  }

  final String tournamentName;
  final int currentRound;
  final String? reportNotice;
  final List<LeagueTeamStanding> standings;
  final LeagueAwardGroup teamAwards;
  final LeagueAwardGroup individualAwards;
  final String? webUrl;
}

class LeaguePlayerRow {
  const LeaguePlayerRow({
    required this.rank,
    required this.name,
    required this.teamName,
    required this.games,
    required this.handicap,
    required this.totalPins,
    required this.average,
    required this.highSeries,
    required this.highGame,
    required this.isMe,
  });

  factory LeaguePlayerRow.fromJson(Map<String, dynamic> json) =>
      LeaguePlayerRow(
        rank: _int(json['rank']),
        name: _string(json['name']),
        teamName: _nullableString(json['teamName']),
        games: _int(json['games']),
        handicap: _int(json['handicap']),
        totalPins: _int(json['totalPins']),
        average: _double(json['average']),
        highSeries: _int(json['highSeries']),
        highGame: _int(json['highGame']),
        isMe: _bool(json['isMe']),
      );

  final int rank;
  final String name;
  final String? teamName;
  final int games;
  final int handicap;
  final int totalPins;
  final double average;
  final int highSeries;
  final int highGame;
  final bool isMe;
}

class LeagueTeamPlayers {
  const LeagueTeamPlayers({
    required this.rank,
    required this.name,
    required this.players,
  });

  factory LeagueTeamPlayers.fromJson(Map<String, dynamic> json) =>
      LeagueTeamPlayers(
        rank: _int(json['rank']),
        name: _string(json['name']),
        players: _maps(json['players'])
            .map(LeaguePlayerRow.fromJson)
            .toList(growable: false),
      );

  final int rank;
  final String name;
  final List<LeaguePlayerRow> players;
}

class LeagueIndividualLeaderboard {
  const LeagueIndividualLeaderboard({
    required this.tournamentName,
    required this.currentRound,
    required this.avgMinParticipationPct,
    required this.top,
    required this.teams,
    required this.webUrl,
  });

  factory LeagueIndividualLeaderboard.fromJson(Map<String, dynamic> json) =>
      LeagueIndividualLeaderboard(
        tournamentName: _string(_map(json['tournament'])['name']),
        currentRound: _int(json['currentRound']),
        avgMinParticipationPct: _int(json['avgMinParticipationPct']),
        top: _maps(json['top'])
            .map(LeaguePlayerRow.fromJson)
            .toList(growable: false),
        teams: _maps(json['teams'])
            .map(LeagueTeamPlayers.fromJson)
            .toList(growable: false),
        webUrl: _nullableString(json['webUrl']),
      );

  final String tournamentName;
  final int currentRound;
  final int avgMinParticipationPct;
  final List<LeaguePlayerRow> top;
  final List<LeagueTeamPlayers> teams;
  final String? webUrl;
}

class LeagueMatchPlayer {
  const LeagueMatchPlayer({
    required this.name,
    required this.handicap,
    required this.games,
    required this.series,
    required this.isMe,
  });

  factory LeagueMatchPlayer.fromJson(Map<String, dynamic> json) =>
      LeagueMatchPlayer(
        name: _string(json['name']),
        handicap: _int(json['handicap']),
        games: _ints(json['games']),
        series: _int(json['series']),
        isMe: _bool(json['isMe']),
      );

  final String name;
  final int handicap;
  final List<int> games;
  final int series;
  final bool isMe;
}

class LeagueMatchSide {
  const LeagueMatchSide({
    required this.name,
    required this.lane,
    required this.points,
    required this.record,
    required this.games,
    required this.total,
    required this.players,
  });

  factory LeagueMatchSide.fromJson(Map<String, dynamic> json) =>
      LeagueMatchSide(
        name: _string(json['name'], '미정'),
        lane: _nullableString(json['lane']),
        points: _nullableDouble(json['points']),
        record: _nullableString(json['record']),
        games: _ints(json['games']),
        total: _int(json['total']),
        players: _maps(json['players'])
            .map(LeagueMatchPlayer.fromJson)
            .toList(growable: false),
      );

  final String name;
  final String? lane;
  final double? points;
  final String? record;
  final List<int> games;
  final int total;
  final List<LeagueMatchPlayer> players;
}

class LeagueMatchup {
  const LeagueMatchup({
    required this.id,
    required this.lanes,
    required this.status,
    required this.teamA,
    required this.teamB,
  });

  factory LeagueMatchup.fromJson(Map<String, dynamic> json) => LeagueMatchup(
    id: _string(json['id']),
    lanes: _nullableString(json['lanes']),
    status: _string(json['status']),
    teamA: LeagueMatchSide.fromJson(_map(json['teamA'])),
    teamB: LeagueMatchSide.fromJson(_map(json['teamB'])),
  );

  final String id;
  final String? lanes;
  final String status;
  final LeagueMatchSide teamA;
  final LeagueMatchSide teamB;
}

class ChampResultRow {
  const ChampResultRow({
    required this.rank,
    required this.name,
    required this.teamName,
    required this.lane,
    required this.handicap,
    required this.games,
    required this.total,
    required this.isFemaleChamp,
    required this.isMe,
  });

  factory ChampResultRow.fromJson(Map<String, dynamic> json) => ChampResultRow(
    rank: _int(json['rank']),
    name: _string(json['name']),
    teamName: _nullableString(json['teamName']),
    lane: _nullableString(json['lane']),
    handicap: _int(json['handicap']),
    games: _ints(json['games']),
    total: _int(json['total']),
    isFemaleChamp: _bool(json['isFemaleChamp']),
    isMe: _bool(json['isMe']),
  );

  final int rank;
  final String name;
  final String? teamName;
  final String? lane;
  final int handicap;
  final List<int> games;
  final int total;
  final bool isFemaleChamp;
  final bool isMe;
}

class LaneAssignment {
  const LaneAssignment({
    required this.lane,
    required this.laneNumber,
    required this.name,
    required this.teamName,
    required this.isMe,
  });

  factory LaneAssignment.fromJson(Map<String, dynamic> json) => LaneAssignment(
    lane: _string(json['lane']),
    laneNumber: _int(json['laneNumber']),
    name: _string(json['name']),
    teamName: _nullableString(json['teamName']),
    isMe: _bool(json['isMe']),
  );

  final String lane;
  final int laneNumber;
  final String name;
  final String? teamName;
  final bool isMe;
}

class CenterRoundDetail {
  const CenterRoundDetail({
    required this.id,
    required this.label,
    required this.date,
    required this.status,
    required this.statusLabel,
    required this.tournamentName,
    required this.tournamentType,
    required this.participantCount,
    required this.myLane,
    required this.webUrl,
    required this.matchups,
    required this.gameCount,
    required this.results,
    required this.lanes,
  });

  factory CenterRoundDetail.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic> tournament = _map(json['tournament']);
    final Map<String, dynamic> league = _map(json['league']);
    final Map<String, dynamic> champ = _map(json['champ']);
    return CenterRoundDetail(
      id: _string(json['id']),
      label: _string(json['label']),
      date: _date(json['date']),
      status: parseTournamentStatus(json['status']),
      statusLabel: _string(json['statusLabel']),
      tournamentName: _string(tournament['name']),
      tournamentType: _string(tournament['type']),
      participantCount: _int(json['participantCount']),
      myLane: _nullableString(json['myLane']),
      webUrl: _nullableString(json['webUrl']),
      matchups: _maps(league['matchups'])
          .map(LeagueMatchup.fromJson)
          .toList(growable: false),
      gameCount: _int(champ['gameCount']) == 0 ? 3 : _int(champ['gameCount']),
      results: _maps(champ['results'])
          .map(ChampResultRow.fromJson)
          .toList(growable: false),
      lanes: _maps(json['lanes'])
          .map(LaneAssignment.fromJson)
          .toList(growable: false),
    );
  }

  final String id;
  final String label;
  final DateTime? date;
  final CenterTournamentStatus status;
  final String statusLabel;
  final String tournamentName;
  final String tournamentType;
  final int participantCount;
  final String? myLane;
  final String? webUrl;
  final List<LeagueMatchup> matchups;
  final int gameCount;
  final List<ChampResultRow> results;
  final List<LaneAssignment> lanes;

  bool get isLeague => tournamentType == 'LEAGUE';
}
