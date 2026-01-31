import * as fs from 'fs';
import * as path from 'path';

export type Language = 'en' | 'zh';
export type GameType = 'hangzhou';

export interface AppConfig {
    nickname: string;
    language: Language;
    gameType: GameType;
    serverUrl: string;
}

const CONFIG_PATH = path.join(process.cwd(), 'config.json');

const DEFAULT_CONFIG: AppConfig = {
    nickname: '',
    language: 'zh', // Default to Chinese as requested
    gameType: 'hangzhou',
    serverUrl: 'ws://localhost:8080'
};

export const ConfigManager = {
    load(): AppConfig {
        try {
            if (fs.existsSync(CONFIG_PATH)) {
                const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
                return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
            }
        } catch (e) {
            console.error("Failed to load config:", e);
        }
        return { ...DEFAULT_CONFIG };
    },

    save(config: AppConfig) {
        try {
            fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
        } catch (e) {
            console.error("Failed to save config:", e);
        }
    }
};

export const TEXT = {
    en: {
        welcomeTitle: "=== 🀄 Mahjong CLI ===",
        id: "ID",
        connected: "Connected to",
        createRoom: "[C] Create Room",
        joinRoom: "[J] Join Room",
        quit: "[Q] Quit",
        settings: "[O] Settings",
        startGame: "[S] Start Game (Auto-fill Bots)",
        waitingOwner: "Waiting for owner to start...",
        currentRoom: "Current Room",
        roomCreated: "Room Created",
        roomJoined: "Successfully Joined Room",
        waitingPlayers: "Waiting for players...",
        yourTurn: "YOUR TURN",
        turn: "'s Turn",
        wall: "Wall",
        myHand: "✊ My Hand",
        myDiscards: "My Discards",
        myMelds: "My Melds",
        controls: "Controls: [⬅️/➡️] Select  |  [⬆️] Discard  |  [Q] Quit",
        actionRequired: "ACTION REQUIRED!",
        options: "Options",
        pass: "[Space] Pass",

        // Settings
        settingsTitle: "=== ⚙️ Settings ===",
        changeNick: "[1] Change Nickname",
        changeLang: "[2] Change Language (Current: EN)",
        gameType: "[3] Game Type (Current: Hangzhou)",
        back: "[B] Back",
        enterNick: "Enter new nickname: ",
        nickUpdated: "Nickname updated.",
        changeServer: "[4] Change Server URL",
        enterServer: "Enter Server URL (e.g. ws://localhost:8080): ",

        // Game Actions
        pong: "Pong",
        kong: "Kong",
        chow: "Chow",
        hu: "Hu",
        score: "Score",
        winCount: "Wins",
        winner: "Winner",
        draw: "Draw",
        dealer: "Dealer",
        total: "Total"
    },
    zh: {
        welcomeTitle: "=== 🀄 命令行麻将 ===",
        id: "用户ID",
        connected: "已连接服务器",
        createRoom: "[C] 创建房间",
        joinRoom: "[J] 加入房间",
        quit: "[Q] 退出",
        settings: "[O] 设置",
        startGame: "[S] 开始游戏 (在座/机器人)",
        waitingOwner: "等待房主开始...",
        currentRoom: "当前房间",
        roomCreated: "房间已创建",
        roomJoined: "成功加入房间",
        waitingPlayers: "等待其他玩家...",
        yourTurn: "轮到你了",
        turn: "的回合",
        wall: "牌墙剩余",
        myHand: "✊ 我的手牌",
        myDiscards: "我的弃牌",
        myMelds: "我的吃碰杠",
        controls: "操作: [⬅️/➡️] 选牌  |  [⬆️] 出牌  |  [Q] 退出",
        actionRequired: "请操作!",
        options: "选项",
        pass: "[空格] 过",

        // Settings
        settingsTitle: "=== ⚙️ 设置 ===",
        changeNick: "[1] 修改昵称",
        changeLang: "[2] 切换语言 (当前: 中文)",
        gameType: "[3] 游戏模式 (当前: 杭州麻将)",
        back: "[B] 返回",
        enterNick: "输入新昵称: ",
        nickUpdated: "昵称已更新.",
        changeServer: "[4] 修改服务器地址",
        enterServer: "输入服务器地址 (例如 ws://localhost:8080): ",

        // Game Actions
        pong: "碰",
        kong: "杠",
        chow: "吃",
        hu: "胡",
        score: "分数",
        winCount: "胜场",
        winner: "获胜者",
        draw: "流局",
        dealer: "庄",
        total: "累计"
    }
};
