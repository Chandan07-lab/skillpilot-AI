// AIChatScreen.js — AI Career Assistant powered by Gemini
import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity, TextInput,
    FlatList, KeyboardAvoidingView, Platform, ActivityIndicator,
    Animated, Pressable, Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

const { width } = Dimensions.get('window');
const BRAND = '#5B5FEF';
const CHAT_STORAGE_KEY = 'skillpilot_ai_chat_history';

const SYSTEM_PROMPT = `You are SkillPilot AI, a friendly and knowledgeable career guidance assistant embedded in the SkillPilot mentorship platform. Your role is to:

1. Help students identify their strengths, interests, and career goals
2. Provide guidance on career paths, skill development, and learning resources
3. Suggest relevant mentors and sessions based on their goals
4. Help interpret RIASEC assessment results and career assessments
5. Offer actionable advice on resume building, interview prep, and professional growth
6. Motivate and encourage students in their learning journey

Keep responses concise, warm, and practical. Use emojis sparingly to make responses friendly. Always be encouraging and solution-focused. If asked about something unrelated to career/skills/learning, gently redirect the conversation.`;

const SUGGESTED_QUESTIONS = [
    "What career suits a RIASEC type 'Investigative'?",
    "How do I prepare for a tech interview?",
    "Which skills should I learn for data science?",
    "How to find the right mentor for me?",
    "Tips to improve my resume",
    "What are the highest paying tech careers?",
];

const TypingDots = ({ theme }) => {
    const dot1 = useRef(new Animated.Value(0)).current;
    const dot2 = useRef(new Animated.Value(0)).current;
    const dot3 = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const anim = (dot, delay) =>
            Animated.loop(
                Animated.sequence([
                    Animated.delay(delay),
                    Animated.timing(dot, { toValue: -6, duration: 300, useNativeDriver: true }),
                    Animated.timing(dot, { toValue: 0, duration: 300, useNativeDriver: true }),
                    Animated.delay(600),
                ])
            );
        const a1 = anim(dot1, 0);
        const a2 = anim(dot2, 160);
        const a3 = anim(dot3, 320);
        a1.start(); a2.start(); a3.start();
        return () => { a1.stop(); a2.stop(); a3.stop(); };
    }, []);

    return (
        <View style={typingStyles.container}>
            {[dot1, dot2, dot3].map((dot, i) => (
                <Animated.View key={i} style={[typingStyles.dot, { backgroundColor: theme.textMuted, transform: [{ translateY: dot }] }]} />
            ))}
        </View>
    );
};

const typingStyles = StyleSheet.create({
    container: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 4 },
    dot: { width: 7, height: 7, borderRadius: 3.5 },
});

const MessageBubble = ({ msg, theme, isDark }) => {
    const isAI = msg.role === 'ai';
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(isAI ? -16 : 16)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 280, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, tension: 100, friction: 8, useNativeDriver: true }),
        ]).start();
    }, []);

    return (
        <Animated.View style={[
            msgStyles.row,
            isAI ? msgStyles.rowLeft : msgStyles.rowRight,
            { opacity: fadeAnim, transform: [{ translateX: slideAnim }] }
        ]}>
            {isAI && (
                <View style={[msgStyles.avatar, { backgroundColor: BRAND }]}>
                    <Ionicons name="sparkles" size={13} color="#fff" />
                </View>
            )}
            <View style={[
                msgStyles.bubble,
                isAI
                    ? [msgStyles.bubbleAI, { backgroundColor: isDark ? '#22222E' : '#EEF2FF', borderColor: isDark ? '#2E2E50' : '#C7D2FE' }]
                    : [msgStyles.bubbleUser, { backgroundColor: BRAND }]
            ]}>
                <Text style={[
                    msgStyles.text,
                    { color: isAI ? theme.text : '#fff' }
                ]}>
                    {msg.text}
                </Text>
                <Text style={[msgStyles.time, { color: isAI ? theme.textMuted : 'rgba(255,255,255,0.6)' }]}>
                    {msg.time}
                </Text>
            </View>
        </Animated.View>
    );
};

const msgStyles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginBottom: 12, paddingHorizontal: 16 },
    rowLeft: { justifyContent: 'flex-start' },
    rowRight: { justifyContent: 'flex-end' },
    avatar: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    bubble: { maxWidth: width * 0.72, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1 },
    bubbleAI: { borderBottomLeftRadius: 4 },
    bubbleUser: { borderBottomRightRadius: 4, borderColor: 'transparent' },
    text: { fontSize: 14.5, lineHeight: 21 },
    time: { fontSize: 10, marginTop: 4, textAlign: 'right' },
});

export default function AIChatScreen({ navigation }) {
    const { theme, isDark } = useTheme();
    const { user } = useAuth();
    const insets = useSafeAreaInsets();
    const flatListRef = useRef(null);

    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showSuggestions, setShowSuggestions] = useState(true);
    const [conversationHistory, setConversationHistory] = useState([]);

    const getTime = () =>
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Load saved history
    useEffect(() => {
        (async () => {
            try {
                const saved = await AsyncStorage.getItem(CHAT_STORAGE_KEY);
                if (saved) {
                    const parsed = JSON.parse(saved);
                    setMessages(parsed.messages || []);
                    setConversationHistory(parsed.history || []);
                    if ((parsed.messages || []).length > 0) setShowSuggestions(false);
                } else {
                    addWelcomeMessage();
                }
            } catch {
                addWelcomeMessage();
            }
        })();
    }, []);

    const addWelcomeMessage = () => {
        const welcome = {
            id: 'welcome',
            role: 'ai',
            text: `Hi ${user?.name?.split(' ')[0] || 'there'}! 👋 I'm your SkillPilot AI Career Assistant.\n\nI can help you with career guidance, skill development, mentor recommendations, and more. What would you like to explore today?`,
            time: getTime(),
        };
        setMessages([welcome]);
    };

    // Save history on updates
    useEffect(() => {
        if (messages.length === 0) return;
        AsyncStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify({ messages, history: conversationHistory })).catch(() => { });
    }, [messages, conversationHistory]);

    const scrollToBottom = useCallback(() => {
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    }, []);

    const sendMessage = useCallback(async (text) => {
        const userText = (text || input).trim();
        if (!userText || isLoading) return;

        const userMsg = {
            id: Date.now().toString(),
            role: 'user',
            text: userText,
            time: getTime(),
        };

        setShowSuggestions(false);
        setInput('');
        setMessages(prev => [...prev, userMsg]);
        setIsLoading(true);
        scrollToBottom();

        const newHistory = [
            ...conversationHistory,
            { role: 'user', parts: [{ text: userText }] }
        ];

        try {
            const response = await api.post('/chat', {
                contents: [
                    { role: 'user', parts: [{ text: SYSTEM_PROMPT + '\n\nConversation starts now.' }] },
                    { role: 'model', parts: [{ text: 'Understood! I\'m ready to help as SkillPilot AI.' }] },
                    ...newHistory,
                ],
                generationConfig: {
                    temperature: 0.7,
                    maxOutputTokens: 800,
                },
            });

            const data = response.data;
            const aiText = data?.candidates?.[0]?.content?.parts?.[0]?.text
                || "I'm sorry, I couldn't process that. Please try again.";

            const aiMsg = {
                id: (Date.now() + 1).toString(),
                role: 'ai',
                text: aiText,
                time: getTime(),
            };

            setConversationHistory([
                ...newHistory,
                { role: 'model', parts: [{ text: aiText }] }
            ]);
            setMessages(prev => [...prev, aiMsg]);
        } catch (err) {
            const errMsg = {
                id: (Date.now() + 1).toString(),
                role: 'ai',
                text: "Sorry, I'm having trouble connecting right now. Please check your internet connection and try again. 🔌",
                time: getTime(),
            };
            setMessages(prev => [...prev, errMsg]);
        } finally {
            setIsLoading(false);
            scrollToBottom();
        }
    }, [input, isLoading, conversationHistory, scrollToBottom]);

    const clearChat = useCallback(async () => {
        await AsyncStorage.removeItem(CHAT_STORAGE_KEY);
        setMessages([]);
        setConversationHistory([]);
        setShowSuggestions(true);
        addWelcomeMessage();
    }, [user]);

    const renderItem = useCallback(({ item }) => {
        if (item.id === '__typing__') {
            return (
                <View style={[msgStyles.row, msgStyles.rowLeft]}>
                    <View style={[msgStyles.avatar, { backgroundColor: BRAND }]}>
                        <Ionicons name="sparkles" size={13} color="#fff" />
                    </View>
                    <View style={[msgStyles.bubble, msgStyles.bubbleAI, {
                        backgroundColor: isDark ? '#22222E' : '#EEF2FF',
                        borderColor: isDark ? '#2E2E50' : '#C7D2FE',
                    }]}>
                        <TypingDots theme={theme} />
                    </View>
                </View>
            );
        }
        return <MessageBubble msg={item} theme={theme} isDark={isDark} />;
    }, [theme, isDark]);

    const displayMessages = isLoading
        ? [...messages, { id: '__typing__' }]
        : messages;

    return (
        <KeyboardAvoidingView
            style={[styles.root, { backgroundColor: theme.background }]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
        >
            {/* Header */}
            <View style={[styles.header, {
                backgroundColor: theme.surface,
                borderBottomColor: theme.border,
                paddingTop: insets.top + 8,
            }]}>
                <TouchableOpacity onPress={() => navigation.openDrawer()} style={styles.headerBtn}>
                    <Ionicons name="menu" size={24} color={theme.text} />
                </TouchableOpacity>

                <View style={styles.headerCenter}>
                    <View style={styles.headerAI}>
                        <Ionicons name="sparkles" size={16} color="#fff" />
                    </View>
                    <View>
                        <Text style={[styles.headerTitle, { color: theme.text }]}>SkillPilot AI</Text>
                        <View style={styles.headerStatus}>
                            <View style={styles.statusDot} />
                            <Text style={[styles.statusText, { color: theme.textMuted }]}>Career Assistant</Text>
                        </View>
                    </View>
                </View>

                <TouchableOpacity onPress={clearChat} style={styles.headerBtn}>
                    <Ionicons name="trash-outline" size={20} color={theme.textSecondary} />
                </TouchableOpacity>
            </View>

            {/* Messages */}
            <FlatList
                ref={flatListRef}
                data={displayMessages}
                keyExtractor={item => item.id}
                renderItem={renderItem}
                contentContainerStyle={styles.listContainer}
                showsVerticalScrollIndicator={false}
                onContentSizeChange={scrollToBottom}
                ListFooterComponent={
                    showSuggestions ? (
                        <View style={styles.suggestionsWrap}>
                            <Text style={[styles.suggestLabel, { color: theme.textMuted }]}>
                                Try asking:
                            </Text>
                            <View style={styles.suggestionsGrid}>
                                {SUGGESTED_QUESTIONS.map((q, i) => (
                                    <Pressable
                                        key={i}
                                        style={({ pressed }) => [
                                            styles.suggestion,
                                            {
                                                backgroundColor: isDark ? theme.surfaceAlt : theme.card,
                                                borderColor: theme.border,
                                                opacity: pressed ? 0.7 : 1,
                                            }
                                        ]}
                                        onPress={() => sendMessage(q)}
                                    >
                                        <Ionicons name="chatbubble-ellipses-outline" size={13} color={BRAND} style={{ marginRight: 6 }} />
                                        <Text style={[styles.suggestionText, { color: theme.textSecondary }]}>{q}</Text>
                                    </Pressable>
                                ))}
                            </View>
                        </View>
                    ) : <View style={{ height: 8 }} />
                }
            />

            {/* Input Bar */}
            <View style={[styles.inputBar, {
                backgroundColor: theme.surface,
                borderTopColor: theme.border,
                paddingBottom: insets.bottom + 8,
            }]}>
                <View style={[styles.inputWrap, {
                    backgroundColor: isDark ? theme.surfaceAlt : '#F5F6FA',
                    borderColor: theme.border,
                }]}>
                    <TextInput
                        style={[styles.input, { color: theme.text }]}
                        placeholder="Ask about careers, skills, mentors..."
                        placeholderTextColor={theme.textMuted}
                        value={input}
                        onChangeText={setInput}
                        multiline
                        maxLength={1000}
                        onSubmitEditing={() => sendMessage()}
                        returnKeyType="send"
                        blurOnSubmit
                    />
                    <TouchableOpacity
                        style={[styles.sendBtn, {
                            backgroundColor: input.trim() && !isLoading ? BRAND : (isDark ? '#2A2A3A' : '#E5E7EB'),
                        }]}
                        onPress={() => sendMessage()}
                        disabled={!input.trim() || isLoading}
                        activeOpacity={0.8}
                    >
                        {isLoading ? (
                            <ActivityIndicator size="small" color="#fff" />
                        ) : (
                            <Ionicons
                                name="send"
                                size={16}
                                color={input.trim() ? '#fff' : theme.textMuted}
                            />
                        )}
                    </TouchableOpacity>
                </View>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    header: {
        flexDirection: 'row', alignItems: 'center',
        paddingHorizontal: 12, paddingBottom: 10,
        borderBottomWidth: 1,
        gap: 8,
    },
    headerBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
    headerAI: {
        width: 38, height: 38, borderRadius: 19,
        backgroundColor: BRAND,
        alignItems: 'center', justifyContent: 'center',
    },
    headerTitle: { fontSize: 16, fontWeight: '700' },
    headerStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
    statusDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#10B981' },
    statusText: { fontSize: 11, fontWeight: '500' },
    listContainer: { paddingTop: 16, paddingBottom: 8, flexGrow: 1 },
    suggestionsWrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
    suggestLabel: { fontSize: 12, fontWeight: '600', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
    suggestionsGrid: { gap: 8 },
    suggestion: {
        flexDirection: 'row', alignItems: 'center',
        borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11,
        borderWidth: 1,
    },
    suggestionText: { fontSize: 13, flex: 1, lineHeight: 18 },
    inputBar: {
        borderTopWidth: 1,
        paddingHorizontal: 12,
        paddingTop: 10,
    },
    inputWrap: {
        flexDirection: 'row', alignItems: 'flex-end',
        borderRadius: 26, borderWidth: 1,
        paddingLeft: 16, paddingRight: 6, paddingVertical: 6,
        gap: 8,
    },
    input: { flex: 1, fontSize: 15, maxHeight: 100, lineHeight: 21, paddingBottom: 2 },
    sendBtn: {
        width: 38, height: 38, borderRadius: 19,
        alignItems: 'center', justifyContent: 'center',
    },
});
