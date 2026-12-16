/*
 * Copyright (C) 2024-2025 EDUmind - Los Mundos Edufis
 * Author: Luis Vilela Acuña
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

// ==========================================
// Ψmotor EDUmind - DAP Drawing Analyzer
// Análisis de dibujo de figura humana (Goodenough-Harris)
// ==========================================

import type { DAPResult, ResultIdentity } from '../types'
import { saveResult, generateResultId } from '../storage'
import type { CapturedDrawing } from './capture'

export interface DAPAnalysisResult {
    hasHead: boolean
    hasTrunk: boolean
    hasArms: boolean
    hasLegs: boolean
    hasFacialFeatures: boolean
    hasHands: boolean
    hasFeet: boolean
    hasNeck: boolean
    hasClothing: boolean
    hasHair: boolean
    proportionScore: number     // 0-10
    detailScore: number         // 0-10
    totalScore: number          // Sum of all criteria
    estimatedMentalAge: number  // Based on Goodenough scale
}

// DAP scoring criteria based on Goodenough-Harris
const DAP_CRITERIA = {
    head: { weight: 1, minAge: 3 },
    trunk: { weight: 1, minAge: 4 },
    arms: { weight: 1, minAge: 4 },
    legs: { weight: 1, minAge: 4 },
    facialFeatures: { weight: 2, minAge: 4 },
    hands: { weight: 1, minAge: 5 },
    feet: { weight: 1, minAge: 5 },
    neck: { weight: 1, minAge: 6 },
    clothing: { weight: 1, minAge: 6 },
    hair: { weight: 1, minAge: 5 },
    proportion: { weight: 2, minAge: 7 },
    details: { weight: 2, minAge: 8 }
}

export class DAPAnalyzer {
    private normalizeIdentity(identityOrSessionCode: ResultIdentity | string): ResultIdentity {
        return typeof identityOrSessionCode === 'string'
            ? { sessionCode: identityOrSessionCode }
            : identityOrSessionCode
    }

    /**
     * Analyze drawing using heuristic approach
     * Returns checklist-based analysis for teacher confirmation
     */
    analyzeDrawing(drawing: CapturedDrawing): DAPAnalysisResult {
        const { imageData } = drawing

        // Basic region analysis
        const regions = this.detectRegions(imageData)

        // Heuristic-based detection (would be enhanced with ML)
        const analysis: DAPAnalysisResult = {
            hasHead: regions.topRegionDensity > 0.1,
            hasTrunk: regions.middleRegionDensity > 0.15,
            hasArms: regions.leftSideDensity > 0.05 && regions.rightSideDensity > 0.05,
            hasLegs: regions.bottomRegionDensity > 0.1,
            hasFacialFeatures: regions.topRegionDetails > 3,
            hasHands: false, // Hard to detect heuristically
            hasFeet: false,
            hasNeck: regions.neckRegionDensity > 0.05,
            hasClothing: false, // Requires more advanced analysis
            hasHair: regions.topMostDensity > 0.1,
            proportionScore: this.calculateProportionScore(regions),
            detailScore: this.calculateDetailScore(regions),
            totalScore: 0,
            estimatedMentalAge: 0
        }

        // Calculate total score
        analysis.totalScore = this.calculateTotalScore(analysis)
        analysis.estimatedMentalAge = this.estimateMentalAge(analysis.totalScore)

        return analysis
    }

    private detectRegions(imageData: ImageData): {
        topRegionDensity: number
        middleRegionDensity: number
        bottomRegionDensity: number
        leftSideDensity: number
        rightSideDensity: number
        neckRegionDensity: number
        topMostDensity: number
        topRegionDetails: number
        totalInkPixels: number
    } {
        const { width, height, data } = imageData

        let totalInk = 0
        let topInk = 0
        let middleInk = 0
        let bottomInk = 0
        let leftInk = 0
        let rightInk = 0
        let neckInk = 0
        let topMostInk = 0

        const topBound = Math.floor(height * 0.25)
        const middleStart = Math.floor(height * 0.25)
        const middleEnd = Math.floor(height * 0.6)
        const bottomStart = Math.floor(height * 0.6)
        const neckStart = Math.floor(height * 0.2)
        const neckEnd = Math.floor(height * 0.3)
        const topMostEnd = Math.floor(height * 0.15)

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idx = (y * width + x) * 4
                // Check if pixel is dark (ink)
                const brightness = (data[idx] + data[idx + 1] + data[idx + 2]) / 3

                if (brightness < 128) {
                    totalInk++

                    if (y < topBound) topInk++
                    if (y >= middleStart && y < middleEnd) middleInk++
                    if (y >= bottomStart) bottomInk++
                    if (x < width / 2) leftInk++
                    else rightInk++
                    if (y >= neckStart && y < neckEnd && x > width * 0.3 && x < width * 0.7) neckInk++
                    if (y < topMostEnd) topMostInk++
                }
            }
        }

        const totalPixels = width * height
        const regionPixels = totalPixels / 4
        const neckPixels = (neckEnd - neckStart) * (width * 0.4)

        // Count distinct clusters in top region for facial features
        const topRegionDetails = this.countClusters(imageData, 0, 0, width, topBound)

        return {
            topRegionDensity: topInk / regionPixels,
            middleRegionDensity: middleInk / (regionPixels * 1.4),
            bottomRegionDensity: bottomInk / (regionPixels * 1.6),
            leftSideDensity: leftInk / (totalPixels / 2),
            rightSideDensity: rightInk / (totalPixels / 2),
            neckRegionDensity: neckInk / neckPixels,
            topMostDensity: topMostInk / (totalPixels * 0.15),
            topRegionDetails,
            totalInkPixels: totalInk
        }
    }

    private countClusters(imageData: ImageData, startX: number, startY: number, endX: number, endY: number): number {
        // Simplified cluster counting - count disconnected regions
        // This is a very basic implementation
        const { width, data } = imageData
        let clusters = 0
        let inCluster = false

        for (let y = startY; y < endY; y += 5) {
            for (let x = startX; x < endX; x++) {
                const idx = (y * width + x) * 4
                const brightness = (data[idx] + data[idx + 1] + data[idx + 2]) / 3

                if (brightness < 128) {
                    if (!inCluster) {
                        clusters++
                        inCluster = true
                    }
                } else {
                    inCluster = false
                }
            }
            inCluster = false
        }

        return Math.min(clusters, 10) // Cap at 10
    }

    private calculateProportionScore(regions: ReturnType<typeof this.detectRegions>): number {
        // Good proportion: head ~25%, trunk ~35%, legs ~40%
        const headRatio = regions.topRegionDensity
        const trunkRatio = regions.middleRegionDensity
        const legRatio = regions.bottomRegionDensity

        // Score based on how close to ideal proportions
        let score = 5 // Base score

        if (headRatio > 0.05 && headRatio < 0.4) score++
        if (trunkRatio > 0.1 && trunkRatio < 0.5) score++
        if (legRatio > 0.1) score++

        // Symmetry bonus
        const symmetry = 1 - Math.abs(regions.leftSideDensity - regions.rightSideDensity) /
            Math.max(regions.leftSideDensity, regions.rightSideDensity, 0.01)
        score += Math.floor(symmetry * 2)

        return Math.min(10, Math.max(0, score))
    }

    private calculateDetailScore(regions: ReturnType<typeof this.detectRegions>): number {
        let score = 0

        // More ink = more detail (up to a point)
        const inkDensity = regions.totalInkPixels / 10000 // Normalize
        score += Math.min(3, inkDensity)

        // Facial features
        score += Math.min(4, regions.topRegionDetails)

        // Has distinct regions
        if (regions.neckRegionDensity > 0.02) score++
        if (regions.topMostDensity > 0.05) score++ // Likely has hair

        return Math.min(10, Math.max(0, Math.round(score)))
    }

    private calculateTotalScore(analysis: DAPAnalysisResult): number {
        let score = 0

        if (analysis.hasHead) score += DAP_CRITERIA.head.weight
        if (analysis.hasTrunk) score += DAP_CRITERIA.trunk.weight
        if (analysis.hasArms) score += DAP_CRITERIA.arms.weight
        if (analysis.hasLegs) score += DAP_CRITERIA.legs.weight
        if (analysis.hasFacialFeatures) score += DAP_CRITERIA.facialFeatures.weight
        if (analysis.hasHands) score += DAP_CRITERIA.hands.weight
        if (analysis.hasFeet) score += DAP_CRITERIA.feet.weight
        if (analysis.hasNeck) score += DAP_CRITERIA.neck.weight
        if (analysis.hasClothing) score += DAP_CRITERIA.clothing.weight
        if (analysis.hasHair) score += DAP_CRITERIA.hair.weight

        score += analysis.proportionScore / 5
        score += analysis.detailScore / 5

        return Math.round(score)
    }

    private estimateMentalAge(totalScore: number): number {
        // Simplified Goodenough scale
        // Score 0-3: ~3 years
        // Score 4-6: ~4-5 years
        // Score 7-10: ~5-6 years
        // Score 11-14: ~6-7 years
        // Score 15+: ~7+ years

        if (totalScore <= 3) return 3
        if (totalScore <= 6) return 4 + (totalScore - 3) / 3
        if (totalScore <= 10) return 5 + (totalScore - 6) / 4
        if (totalScore <= 14) return 6 + (totalScore - 10) / 4
        return Math.min(12, 7 + (totalScore - 14) / 5)
    }

    /**
     * Create test result for storage
     */
    createResult(analysis: DAPAnalysisResult, identityOrSessionCode: ResultIdentity | string): DAPResult {
        const identity = this.normalizeIdentity(identityOrSessionCode)

        return {
            id: generateResultId(),
            testType: 'dap',
            sessionCode: identity.sessionCode,
            participantId: identity.participantId,
            participantCode: identity.participantCode,
            participantAlias: identity.participantAlias,
            participantGroup: identity.participantGroup,
            participantAgeRange: identity.participantAgeRange,
            timestamp: Date.now(),
            duration: 0,
            score: Math.round(analysis.totalScore),
            metrics: {
                hasHead: analysis.hasHead ? 1 : 0,
                hasTrunk: analysis.hasTrunk ? 1 : 0,
                hasArms: analysis.hasArms ? 1 : 0,
                hasLegs: analysis.hasLegs ? 1 : 0,
                hasFacialFeatures: analysis.hasFacialFeatures ? 1 : 0,
                proportionScore: analysis.proportionScore,
                detailScore: analysis.detailScore,
                estimatedMentalAge: Math.round(analysis.estimatedMentalAge * 10) / 10
            },
            notes: `Edad mental estimada: ${analysis.estimatedMentalAge.toFixed(1)} años`
        }
    }

    /**
     * Save result to storage
     */
    async saveAnalysis(analysis: DAPAnalysisResult, identityOrSessionCode: ResultIdentity | string): Promise<DAPResult> {
        const result = this.createResult(analysis, identityOrSessionCode)
        await saveResult(result)
        return result
    }
}
